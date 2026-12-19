import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as tar from "tar";
import { FRONTEND_ROOT, HARNESS_DIST_NPM, TARBALLS_DIR, WORKSPACE_YAML } from "./paths.ts";

const DSH_PACKAGES_CATEGORIES = [
  "bundle",
  "client",
  "vue-ui",
  "extensions",
  "experimental",
  "host",
  "test-support",
] as const;

function discoverWorkspaceOverrides(): string[] {
  const names = new Set<string>(["@deepseek-ai/dsh-web-frontend"]);
  for (const category of DSH_PACKAGES_CATEGORIES) {
    const baseDir = join(FRONTEND_ROOT, "dsh-packages", category);
    if (!existsSync(baseDir)) continue;
    for (const entry of readdirSync(baseDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const pkgPath = join(baseDir, entry.name, "package.json");
      if (!existsSync(pkgPath)) continue;
      const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { name?: string };
      // Same-name overrides (Layer 1 & Layer 3) override upstream transitive dependencies;
      // independent *-vue packages (Layer 2) are referenced directly by dsh-web-app / patch.
      if (pkg.name && pkg.name.startsWith("@deepseek-ai/") && !pkg.name.endsWith("-vue")) {
        names.add(pkg.name);
      }
    }
  }
  return [...names].toSorted();
}

/** Minimal runtime packages from `deepseek-harness/dist/npm/` needed to align with S2/S3. */
const RUNTIME_ALIGNMENT_PACKAGES = [
  "@deepseek-ai/dsh-api-gateway",
  "@deepseek-ai/dsh-api-remotes",
  "@deepseek-ai/dsh-client-locale",
  "@deepseek-ai/dsh-client-modules",
  "@deepseek-ai/dsh-client-store",
  "@deepseek-ai/dsh-package-manifest",
  "@deepseek-ai/dsh-typert-registry",
];

const VENDOR_TARBALLS: Record<string, string> = {};

function readFrontendVersion(): string {
  return (
    JSON.parse(readFileSync(join(FRONTEND_ROOT, "package.json"), "utf8")) as { version: string }
  ).version;
}

function tarballFilename(pkgName: string, version: string): string {
  const unscoped = pkgName.slice("@deepseek-ai/".length);
  return `deepseek-ai-${unscoped}-${version}.tgz`;
}

function packageNameFromTarball(filename: string, version: string): string {
  for (const [pkgName, vendorFile] of Object.entries(VENDOR_TARBALLS)) {
    if (filename === vendorFile) return pkgName;
  }
  const suffix = `-${version}.tgz`;
  if (!filename.startsWith("deepseek-ai-") || !filename.endsWith(suffix)) {
    throw new Error(`sync-tarballs: unexpected tarball filename ${JSON.stringify(filename)}`);
  }
  return `@deepseek-ai/${filename.slice("deepseek-ai-".length, -suffix.length)}`;
}

async function readEntryText(tgzPath: string, entryPath: string): Promise<string | undefined> {
  let found: string | undefined;
  await tar.t({
    file: tgzPath,
    onReadEntry(entry) {
      if (entry.path !== entryPath) {
        entry.resume();
        return;
      }
      const chunks: Buffer[] = [];
      entry.on("data", (chunk: Buffer) => chunks.push(chunk));
      entry.on("end", () => {
        found = Buffer.concat(chunks).toString("utf8");
      });
    },
  });
  return found;
}

async function replaceHostIndexFromUpstream(targetTgz: string, upstreamTgz: string): Promise<void> {
  const stage = mkdtempSync(join(tmpdir(), "dsh-sync-tgz-"));
  try {
    const targetExtract = join(stage, "target");
    const upstreamExtract = join(stage, "upstream");
    mkdirSync(targetExtract, { recursive: true });
    mkdirSync(upstreamExtract, { recursive: true });
    await tar.x({ file: targetTgz, cwd: targetExtract, strict: true });
    await tar.x({ file: upstreamTgz, cwd: upstreamExtract, strict: true });
    const upstreamIndex = join(upstreamExtract, "package/lib/index.js");
    const targetIndex = join(targetExtract, "package/lib/index.js");
    if (!existsSync(upstreamIndex)) {
      throw new Error(`sync-tarballs: missing package/lib/index.js in ${upstreamTgz}`);
    }
    copyFileSync(upstreamIndex, targetIndex);
    await tar.c({ gzip: true, file: targetTgz, cwd: targetExtract, portable: true }, ["package"]);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

function buildOverridesBlock(tarballFiles: readonly string[], version: string): string {
  const nonDsh = [
    '  "vite@*": "catalog:"',
    '  "vitest@*": "catalog:"',
    '  "extract-zip>yauzl": "3.4.0"',
    // TypeScript 6 satisfies peers still declared for TypeScript 5.
    '  "typescript:peer": ">=5 <7"',
    // Keep Vitest peers on the catalog pin. Replaces peerDependencyRules.allowAny.
    '  "vitest:peer": "catalog:"',
    // SDK 2.11 peers require @opentelemetry/api <1.10; ^1.9.1 otherwise floats to 1.10.0.
    '  "@opentelemetry/api": "1.9.1"',
  ];
  const workspaceOverrides = discoverWorkspaceOverrides();
  const wsLines = workspaceOverrides.map((name) => `  "${name}": "workspace:*"`);
  const tgzLines = tarballFiles.toSorted().map((file) => {
    const name = packageNameFromTarball(file, version);
    return `  "${name}": "file:build-overrides/tarballs/${file}"`;
  });
  return [...nonDsh, ...wsLines, ...tgzLines].join("\n");
}

function splitWorkspaceYaml(text: string): { head: string; overridesBody: string; tail: string } {
  const normalized = text.replaceAll("\r\n", "\n");
  const ovIdx = normalized.indexOf("\noverrides:\n");
  const endMarker = "\n# pnpm 10+ blocks";
  const endIdx = normalized.indexOf(endMarker);
  if (ovIdx === -1 || endIdx === -1 || endIdx <= ovIdx) {
    throw new Error(
      "sync-tarballs: pnpm-workspace.yaml must contain overrides: before the allowBuilds comment",
    );
  }
  return {
    head: normalized.slice(0, ovIdx + "\noverrides:\n".length),
    overridesBody: normalized.slice(ovIdx + "\noverrides:\n".length, endIdx).trimEnd(),
    tail: normalized.slice(endIdx + 1),
  };
}

const PURE_UPSTREAM_RUNTIME_PACKAGES = new Set([
  "@deepseek-ai/dsh-api-gateway",
  "@deepseek-ai/dsh-api-remotes",
  "@deepseek-ai/dsh-client-store",
  "@deepseek-ai/dsh-package-manifest",
  "@deepseek-ai/dsh-typert-registry",
]);

async function syncRuntimeTarball(
  pkg: string,
  src: string,
  dest: string,
  forceRuntime: boolean,
): Promise<void> {
  if (forceRuntime || PURE_UPSTREAM_RUNTIME_PACKAGES.has(pkg) || !existsSync(dest)) {
    copyFileSync(src, dest);
    return;
  }
  const stage = mkdtempSync(join(tmpdir(), "dsh-sync-rt-"));
  try {
    const destDir = join(stage, "dest");
    const srcDir = join(stage, "src");
    mkdirSync(destDir, { recursive: true });
    mkdirSync(srcDir, { recursive: true });
    await tar.x({ file: dest, cwd: destDir, strict: true });
    await tar.x({ file: src, cwd: srcDir, strict: true });

    const destClientJs = join(destDir, "package/lib/client.js");
    const destClientMap = join(destDir, "package/lib/client.js.map");
    const destIndexJs = join(destDir, "package/lib/index.js");
    const hasStaticLinked =
      existsSync(destIndexJs) &&
      readFileSync(destIndexJs, "utf8").includes("__$dsh_client_module_manifest");

    if (pkg === "@deepseek-ai/dsh-client-modules" || hasStaticLinked) {
      copyFileSync(join(srcDir, "package/package.json"), join(destDir, "package/package.json"));
      await tar.c({ gzip: true, file: dest, cwd: destDir, portable: true }, ["package"]);
      return;
    }

    const hadClientJs = existsSync(destClientJs);
    const savedClientJs = hadClientJs ? readFileSync(destClientJs) : undefined;
    const savedClientMap = existsSync(destClientMap) ? readFileSync(destClientMap) : undefined;
    copyFileSync(src, dest);
    if (savedClientJs !== undefined) {
      const reStage = join(stage, "re");
      mkdirSync(reStage, { recursive: true });
      await tar.x({ file: dest, cwd: reStage, strict: true });
      writeFileSync(join(reStage, "package/lib/client.js"), savedClientJs);
      if (savedClientMap !== undefined) {
        writeFileSync(join(reStage, "package/lib/client.js.map"), savedClientMap);
      }
      await tar.c({ gzip: true, file: dest, cwd: reStage, portable: true }, ["package"]);
    }
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

async function runWrite(forceRuntime: boolean): Promise<void> {
  const version = readFrontendVersion();
  if (!existsSync(HARNESS_DIST_NPM)) {
    throw new Error(
      `sync-tarballs: missing ${HARNESS_DIST_NPM}; run "vp run upstream:prepare" first`,
    );
  }
  for (const pkg of RUNTIME_ALIGNMENT_PACKAGES) {
    const file = tarballFilename(pkg, version);
    const src = join(HARNESS_DIST_NPM, file);
    if (!existsSync(src)) {
      throw new Error(`sync-tarballs: missing ${file} in ${HARNESS_DIST_NPM}`);
    }
    const dest = join(TARBALLS_DIR, file);
    await syncRuntimeTarball(pkg, src, dest, forceRuntime);
  }

  const tarballs = readdirSync(TARBALLS_DIR)
    .filter((f) => f.endsWith(".tgz"))
    .toSorted();
  const fixedHybrid: string[] = [];
  for (const file of tarballs) {
    const tgzPath = join(TARBALLS_DIR, file);
    const indexJs = await readEntryText(tgzPath, "package/lib/index.js");
    if (indexJs !== undefined && indexJs.includes("@Remote")) {
      const upstreamTgz = join(HARNESS_DIST_NPM, file);
      if (!existsSync(upstreamTgz)) {
        throw new Error(
          `sync-tarballs: ${file} has un-downleveled @Remote in lib/index.js and no upstream tarball exists`,
        );
      }
      await replaceHostIndexFromUpstream(tgzPath, upstreamTgz);
      fixedHybrid.push(file);
    }
  }

  const { head, tail } = splitWorkspaceYaml(readFileSync(WORKSPACE_YAML, "utf8"));
  const nextYaml = `${head}${buildOverridesBlock(tarballs, version)}\n\n${tail}`;
  writeFileSync(WORKSPACE_YAML, nextYaml, "utf8");
  process.stdout.write(
    `${JSON.stringify(
      {
        mode: "write",
        version,
        tarballCount: tarballs.length,
        workspaceOverrides: discoverWorkspaceOverrides().length,
        fixedHybridIndexCount: fixedHybrid.length,
        fixedHybrid,
      },
      null,
      2,
    )}\n`,
  );
}

async function runCheck(): Promise<void> {
  const version = readFrontendVersion();
  const tarballs = readdirSync(TARBALLS_DIR)
    .filter((f) => f.endsWith(".tgz"))
    .toSorted();
  const errors: string[] = [];

  for (const pkg of RUNTIME_ALIGNMENT_PACKAGES) {
    const file = tarballFilename(pkg, version);
    if (!tarballs.includes(file)) {
      errors.push(`missing required runtime alignment tarball: ${file}`);
    }
  }
  for (const [pkg, file] of Object.entries(VENDOR_TARBALLS)) {
    if (!tarballs.includes(file)) {
      errors.push(`missing required vendor tarball for ${pkg}: ${file}`);
    }
  }

  for (const file of tarballs) {
    const tgzPath = join(TARBALLS_DIR, file);
    const indexJs = await readEntryText(tgzPath, "package/lib/index.js");
    if (indexJs !== undefined && indexJs.includes("@Remote")) {
      errors.push(`${file}: package/lib/index.js contains un-downleveled @Remote decorator`);
    }
  }

  const { overridesBody } = splitWorkspaceYaml(readFileSync(WORKSPACE_YAML, "utf8"));
  const expectedOverridesBody = buildOverridesBlock(tarballs, version);
  if (overridesBody !== expectedOverridesBody) {
    errors.push(
      "pnpm-workspace.yaml overrides block is out of sync with build-overrides/tarballs (run `vp run tarballs:sync`)",
    );
  }

  if (errors.length > 0) {
    console.error(JSON.stringify({ status: "failed", errors }, null, 2));
    process.exitCode = 1;
    return;
  }
  process.stdout.write(
    `${JSON.stringify(
      {
        status: "ok",
        version,
        tarballCount: tarballs.length,
        workspaceOverrides: discoverWorkspaceOverrides().length,
      },
      null,
      2,
    )}\n`,
  );
}

export async function runSyncTarballs(rawArgs: readonly string[] = []): Promise<void> {
  const flags = new Set(rawArgs);
  if (flags.has("--write")) {
    await runWrite(flags.has("--force-runtime"));
    return;
  }
  if (flags.has("--check")) {
    await runCheck();
    return;
  }
  throw new Error("usage: dsh-overrides sync-tarballs <--write|--check>");
}
