import { readJSON } from "@eap/node-utils";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import * as tar from "tar";
import { FRONTEND_ROOT } from "./paths.ts";

export interface VerifyOverridesResult {
  status: "ok";
  frontendVersion: string;
  importedCommit: string;
  tarballCount: number;
  workspaceClientPackageCount: number;
  reactRuntimeLeaks: number;
  tarballs: string[];
}

/**
 * Non-UI core client services that must stay upstream-aligned and must never be
 * replaced by S3 workspace overrides (Layer 4 in docs/architecture.md).
 */
const NON_OVERRIDABLE_CORE_PACKAGES = new Set([
  "@deepseek-ai/dsh-api-remotes",
  "@deepseek-ai/dsh-client-connection",
  "@deepseek-ai/dsh-client-locale",
  "@deepseek-ai/dsh-client-modules",
  "@deepseek-ai/dsh-client-store",
]);

const FORBIDDEN_REACT_RUNTIME_RE =
  /require\(["'](?:react|react\/jsx-runtime|react\/jsx-dev-runtime|react-dom|react-dom\/client|@tanstack\/react-virtual)["']\)/g;

const FORBIDDEN_REACT_PKG_DEPS = new Set([
  "react",
  "react-dom",
  "@tanstack/react-virtual",
  "@testing-library/react",
  "qrcode.react",
  "@fortune-sheet/react",
  "@deepseek-ai/dsh-client-ui-react",
]);

const DSH_PACKAGES_CATEGORIES = [
  "bundle",
  "client",
  "vue-ui",
  "extensions",
  "experimental",
  "host",
  "test-support",
] as const;

function readTarballClientJs(tarballPath: string): string {
  let content = "";
  tar.t({
    file: tarballPath,
    sync: true,
    onReadEntry: (entry) => {
      if (entry.path === "package/lib/client.js") {
        const chunks: Buffer[] = [];
        entry.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
        });
        entry.on("end", () => {
          content = Buffer.concat(chunks).toString("utf8");
        });
      }
    },
  });
  return content;
}

function collectEndpoints(
  ownerLabel: string,
  clientJs: string,
  endpointOwners: Map<string, string[]>,
): void {
  if (!clientJs || !clientJs.includes("remote.$mount")) return;
  const endpointPattern = /"([a-zA-Z0-9_]+\/[a-zA-Z0-9_]+)":\{service:/g;
  const seen = new Set<string>();
  for (const match of clientJs.matchAll(endpointPattern)) {
    const endpoint = match[1];
    if (!endpoint || seen.has(endpoint)) continue;
    seen.add(endpoint);
    const owners = endpointOwners.get(endpoint) ?? [];
    owners.push(ownerLabel);
    endpointOwners.set(endpoint, owners);
  }
}

export function verifyOverrides(frontendRoot: string = FRONTEND_ROOT): VerifyOverridesResult {
  const rootPkg = readJSON<{ version: string }>(join(frontendRoot, "package.json"));
  const upstreamLock = readJSON<{ importedCommit: string }>(
    join(frontendRoot, "upstream-lock.json"),
  );
  const tarballsDir = join(frontendRoot, "build-overrides", "tarballs");
  const tarballs = existsSync(tarballsDir)
    ? readdirSync(tarballsDir).filter((f) => f.endsWith(".tgz"))
    : [];

  const endpointOwners = new Map<string, string[]>();
  const reactLeaks: string[] = [];

  for (const tarball of tarballs) {
    const clientJs = readTarballClientJs(join(tarballsDir, tarball));
    collectEndpoints(tarball, clientJs, endpointOwners);
    const leaks = [...clientJs.matchAll(FORBIDDEN_REACT_RUNTIME_RE)].map((m) => m[0]);
    if (leaks.length > 0) {
      reactLeaks.push(`${tarball}: ${[...new Set(leaks)].join(", ")}`);
    }
  }

  let workspaceClientPackageCount = 0;
  const missingArtifacts: string[] = [];
  const forbiddenDeps: string[] = [];

  for (const category of DSH_PACKAGES_CATEGORIES) {
    const baseDir = join(frontendRoot, "dsh-packages", category);
    if (!existsSync(baseDir)) continue;
    for (const entry of readdirSync(baseDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const pkgDir = join(baseDir, entry.name);
      const pkgPath = join(pkgDir, "package.json");
      if (!existsSync(pkgPath)) continue;
      const pkg = readJSON<{
        name?: string;
        main?: string;
        dsh?: { client?: unknown };
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        peerDependencies?: Record<string, string>;
      }>(pkgPath);
      const pkgName = pkg.name ?? `dsh-packages/${category}/${entry.name}`;
      if (pkg.name && NON_OVERRIDABLE_CORE_PACKAGES.has(pkg.name)) {
        throw new Error(
          `verify-overrides: core non-UI package ${pkg.name} must not be overridden in dsh-packages/`,
        );
      }

      const allDeps = {
        ...pkg.dependencies,
        ...pkg.devDependencies,
        ...pkg.peerDependencies,
      };
      for (const dep of Object.keys(allDeps)) {
        if (FORBIDDEN_REACT_PKG_DEPS.has(dep)) {
          forbiddenDeps.push(`${pkgName}: ${dep}`);
        }
      }

      if (pkg.dsh?.client !== undefined) {
        workspaceClientPackageCount += 1;
        const libDir = join(pkgDir, "lib");
        const clientBundlePath = join(libDir, "client.js");
        if (!existsSync(clientBundlePath)) {
          missingArtifacts.push(`${pkgName}: missing lib/client.js`);
        } else {
          for (const file of readdirSync(libDir).filter(
            (f) => f.startsWith("client") && f.endsWith(".js"),
          )) {
            const code = readFileSync(join(libDir, file), "utf8");
            collectEndpoints(`${pkgName}/${file}`, code, endpointOwners);
            const leaks = [...code.matchAll(FORBIDDEN_REACT_RUNTIME_RE)].map((m) => m[0]);
            if (leaks.length > 0) {
              reactLeaks.push(`${pkgName}/${file}: ${[...new Set(leaks)].join(", ")}`);
            }
          }
        }
        if (pkg.main === "lib/index.js" && !existsSync(join(pkgDir, "lib", "index.js"))) {
          missingArtifacts.push(`${pkgName}: missing lib/index.js`);
        }
      }
    }
  }

  const conflicts: string[] = [];
  for (const [endpoint, owners] of endpointOwners) {
    if (owners.length > 1) {
      conflicts.push(`${endpoint}: ${owners.join(", ")}`);
    }
  }
  if (conflicts.length > 0) {
    throw new Error(
      `verify-overrides: duplicate Typert remote.$mount endpoints:\n${conflicts.join("\n")}`,
    );
  }
  if (forbiddenDeps.length > 0) {
    throw new Error(
      `verify-overrides: forbidden React package dependencies in dsh-packages/:\n${forbiddenDeps.join("\n")}`,
    );
  }
  if (missingArtifacts.length > 0) {
    throw new Error(
      `verify-overrides: missing built client/host artifacts in dsh-packages/:\n${missingArtifacts.join("\n")}`,
    );
  }
  if (reactLeaks.length > 0) {
    throw new Error(
      `verify-overrides: forbidden React runtime requires in client bundles:\n${reactLeaks.join("\n")}`,
    );
  }

  return {
    status: "ok",
    frontendVersion: rootPkg.version,
    importedCommit: upstreamLock.importedCommit,
    tarballCount: tarballs.length,
    workspaceClientPackageCount,
    reactRuntimeLeaks: 0,
    tarballs,
  };
}

export function runVerifyOverrides(): void {
  const result = verifyOverrides();
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}
