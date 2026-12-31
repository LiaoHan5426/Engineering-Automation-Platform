import { dshPackageGroups, readJSON } from "@eap/node-utils";
import { existsSync, globSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import * as tar from "tar";
import { FRONTEND_ROOT, HARNESS_DIR } from "./paths.ts";
import { verifyCatalogPins } from "./version-plan.ts";
import {
  clientScript,
  mergeWebPatches,
  usesReactRuntime,
  webPatch,
  type WebPatchData,
} from "./web-patch.ts";

/** An external Web profile only receives Vue workspace links from root devDependencies. */
export function verifyWebLinks(
  inserted: readonly string[],
  devDependencies: Record<string, string>,
) {
  const missing = inserted.filter(
    (name) => name.endsWith("-vue") && !devDependencies[name]?.startsWith("workspace:"),
  );
  if (missing.length)
    throw new Error(
      `verify-overrides: missing Web profile workspace links in root devDependencies:\n${missing.join("\n")}`,
    );
}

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

const extractServiceKeys = (text: string) =>
  new Set(
    [...text.matchAll(/\bsuper\(\s*[\w$]+\s*,\s*['"`]([\w-]+(?::[\w-]+)+)['"`]/g)].map(
      (match) => match[1],
    ),
  );

export function verifyServiceKeys(name: string, source: string, client: string) {
  const registered = extractServiceKeys(client);
  for (const key of extractServiceKeys(source))
    if (!registered.has(key))
      throw new Error(`${name}: missing client service registration ${key}`);
}

function readClientParts(tarballPath: string) {
  let content = "";
  let source = "";
  tar.t({
    file: tarballPath,
    sync: true,
    onReadEntry: (entry) => {
      const bundle = entry.path === "package/lib/client.js";
      if (bundle || /^package\/src\/client\/.*\.tsx?$/.test(entry.path)) {
        const chunks: Buffer[] = [];
        entry.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
        });
        entry.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          if (bundle) content = text;
          else source += `\n${text}`;
        });
      }
    },
  });
  return { source, content };
}

export function verifyHybridUpgrade(retained: string, incoming: string) {
  const { content } = readClientParts(retained);
  const { source } = readClientParts(incoming);
  if (!content.trim()) throw new Error(`${retained}: missing retained Vue client`);
  if (!source.trim()) throw new Error(`${incoming}: missing incoming client sources`);
  verifyServiceKeys(`${retained} -> ${incoming}`, source, content);
}

function readTarballClientJs(tarballPath: string): string {
  const { source, content } = readClientParts(tarballPath);
  verifyServiceKeys(tarballPath, source, content);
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

const UPSTREAM_PACKAGE_ALIASES: Readonly<Record<string, string>> = {
  "@deepseek-ai/dsh-client-ui-vue": "@deepseek-ai/dsh-client-ui-react",
  "@deepseek-ai/dsh-client-ui-permission-presets-vue":
    "@deepseek-ai/dsh-client-ui-permission-presets",
};

function hasReactSource(dir: string): boolean {
  if (!existsSync(dir)) return false;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (hasReactSource(join(dir, entry.name))) return true;
    } else if (
      entry.isFile() &&
      clientScript.test(entry.name) &&
      usesReactRuntime(entry.name, readFileSync(join(dir, entry.name), "utf8"))
    ) {
      return true;
    }
  }
  return false;
}

function collectHarnessPackageInfo(
  harnessDir: string,
): Map<string, { usesReact: boolean }> | undefined {
  const packagesDir = join(harnessDir, "packages");
  if (!existsSync(packagesDir)) return undefined;
  const info = new Map<string, { usesReact: boolean }>();
  for (const group of readdirSync(packagesDir, { withFileTypes: true })) {
    if (!group.isDirectory()) continue;
    const groupDir = join(packagesDir, group.name);
    for (const pkg of readdirSync(groupDir, { withFileTypes: true })) {
      if (!pkg.isDirectory()) continue;
      const pkgJsonPath = join(groupDir, pkg.name, "package.json");
      if (!existsSync(pkgJsonPath)) continue;
      const parsed = readJSON<{ name?: string }>(pkgJsonPath);
      if (!parsed.name) continue;
      info.set(parsed.name, {
        get usesReact() {
          return hasReactSource(join(groupDir, pkg.name, "src", "client"));
        },
      });
    }
  }
  return info;
}

function verifyUpstreamAndPatchAlignment(
  frontendRoot: string,
  tarballNames: Set<string>,
  workspacePkgNames: Set<string>,
  workspaceOverrideCheckList: Array<{ category: string; name: string }>,
): void {
  const harnessInfo = collectHarnessPackageInfo(HARNESS_DIR);
  if (harnessInfo !== undefined) {
    const orphans: string[] = [];
    for (const { category, name } of workspaceOverrideCheckList) {
      if (category === "bundle" || category === "vue-ui") continue;
      const baseName = name.replace(/-vue$/, "");
      const alias = UPSTREAM_PACKAGE_ALIASES[name];
      if (
        !harnessInfo.has(name) &&
        !harnessInfo.has(baseName) &&
        !(alias && harnessInfo.has(alias))
      ) {
        orphans.push(name);
      }
    }
    if (orphans.length > 0) {
      throw new Error(
        `verify-overrides: orphan dsh-packages/ with no upstream counterpart in deepseek-harness:\n${orphans.join("\n")}`,
      );
    }
  }

  const upstreamBundleDir = join(HARNESS_DIR, "packages", "bundle", "web-app");
  const upstreamPatchPath = join(upstreamBundleDir, "cordis.patch.yml");
  const vuePatchPath = join(
    frontendRoot,
    "dsh-packages",
    "bundle",
    "web-app",
    "vue-client.patch.yml",
  );
  if (!existsSync(upstreamPatchPath) || !existsSync(vuePatchPath)) return;

  const upstreamPatches = globSync("**/*.patch.yml", { cwd: upstreamBundleDir })
    .toSorted()
    .map((rel) => readFileSync(join(upstreamBundleDir, rel), "utf8"));
  const upstreamPatch = mergeWebPatches(upstreamPatches);
  const vuePatch = readFileSync(vuePatchPath, "utf8");
  verifyWebRows(
    frontendRoot,
    upstreamPatch,
    vuePatch,
    tarballNames,
    workspacePkgNames,
    harnessInfo,
  );
}

export function verifyWebRows(
  frontendRoot: string,
  upstreamPatch: string | WebPatchData,
  vuePatch: string,
  tarballNames: Set<string>,
  workspacePkgNames: Set<string>,
  harnessInfo: ReadonlyMap<string, { usesReact: boolean }> | undefined,
) {
  const { disabled: disabledIds, inserted } = webPatch(vuePatch);
  const insertedNames = inserted.map((row) => row.name);
  const upstream = typeof upstreamPatch === "string" ? webPatch(upstreamPatch) : upstreamPatch;
  const staleDisabled = [...disabledIds].filter((id) => !upstream.ids.has(id));
  if (staleDisabled.length > 0) {
    throw new Error(
      `verify-overrides: stale disabled Row IDs in vue-client.patch.yml (removed upstream):\n${staleDisabled.join("\n")}`,
    );
  }

  const missingInserted = insertedNames.filter((name) => !workspacePkgNames.has(name));
  if (missingInserted.length > 0) {
    throw new Error(
      `verify-overrides: vue-client.patch.yml inserts missing workspace packages:\n${missingInserted.join("\n")}`,
    );
  }

  const root = readJSON<{ devDependencies: Record<string, string> }>(
    join(frontendRoot, "package.json"),
  );
  verifyWebLinks(insertedNames, root.devDependencies);
  const unportedUiRows: string[] = [];
  for (const { id, name } of upstream.inserted) {
    if (
      !disabledIds.has(id) &&
      !workspacePkgNames.has(name) &&
      !tarballNames.has(name) &&
      harnessInfo?.get(name)?.usesReact
    ) {
      unportedUiRows.push(`${id} -> ${name}`);
    }
  }
  if (unportedUiRows.length > 0) {
    throw new Error(
      `verify-overrides: upstream web-app UI rows neither overridden nor disabled in vue-client.patch.yml:\n${unportedUiRows.join("\n")}`,
    );
  }
}

export function verifyOverrides(frontendRoot: string = FRONTEND_ROOT): VerifyOverridesResult {
  verifyCatalogPins(frontendRoot);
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
  const tarballPkgNames = new Set<string>();

  for (const tarball of tarballs) {
    const tgzPath = join(tarballsDir, tarball);
    const clientJs = readTarballClientJs(tgzPath);
    collectEndpoints(tarball, clientJs, endpointOwners);
    const leaks = [...clientJs.matchAll(FORBIDDEN_REACT_RUNTIME_RE)].map((m) => m[0]);
    if (leaks.length > 0) {
      reactLeaks.push(`${tarball}: ${[...new Set(leaks)].join(", ")}`);
    }
    const pkgSlugMatch = /^(deepseek-ai-dsh-.+)-\d+\.\d+\.\d+.*\.tgz$/.exec(tarball);
    if (pkgSlugMatch?.[1]) {
      tarballPkgNames.add(`@deepseek-ai/${pkgSlugMatch[1].slice("deepseek-ai-".length)}`);
    }
  }

  let workspaceClientPackageCount = 0;
  const missingArtifacts: string[] = [];
  const forbiddenDeps: string[] = [];
  const workspacePkgNames = new Set<string>();
  const workspaceOverrideCheckList: Array<{ category: string; name: string }> = [];

  for (const category of dshPackageGroups(frontendRoot)) {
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
      if (pkg.name) {
        workspacePkgNames.add(pkg.name);
        workspaceOverrideCheckList.push({ category, name: pkg.name });
      }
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

  verifyUpstreamAndPatchAlignment(
    frontendRoot,
    tarballPkgNames,
    workspacePkgNames,
    workspaceOverrideCheckList,
  );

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
