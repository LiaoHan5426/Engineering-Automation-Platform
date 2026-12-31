import {
  copyFileSync,
  cpSync,
  renameSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { dshPackageGroups, removePath } from "@eap/node-utils";
import * as tar from "tar";
import { assertArchiveSet, tarballPolicy } from "./policy.ts";
import { FRONTEND_ROOT, HARNESS_DIST_NPM, TARBALLS_DIR, WORKSPACE_YAML } from "./paths.ts";

function discoverWorkspaceOverrides(): string[] {
  const names = new Set<string>(["@deepseek-ai/dsh-web-frontend"]);
  for (const category of dshPackageGroups(FRONTEND_ROOT)) {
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
function alignmentPackages() {
  return tarballPolicy().filter((item) => item.mode !== "hybrid");
}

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
    removePath(stage);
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

/** Use upstream bytes unless policy explicitly retains a local client. Publish on the destination volume. */
export async function publishArchive(
  src: string,
  dest: string,
  previous: string,
  mode: ReturnType<typeof tarballPolicy>[number]["mode"],
) {
  const publish = mkdtempSync(join(dirname(dest), ".publish-"));
  const staged = join(publish, "archive.tgz");
  try {
    if (mode === "static" || mode === "runtime" || !existsSync(previous)) {
      copyFileSync(src, staged);
    } else {
      const stage = mkdtempSync(join(tmpdir(), "dsh-up-tgz-"));
      const oldDir = join(stage, "old");
      const newDir = join(stage, "new");
      mkdirSync(oldDir, { recursive: true });
      mkdirSync(newDir, { recursive: true });

      try {
        await tar.x({ file: previous, cwd: oldDir, strict: true });

        await tar.x({ file: src, cwd: newDir, strict: true });
        const oldClientJs = join(oldDir, "package/lib/client.js");
        const oldClientMap = join(oldDir, "package/lib/client.js.map");
        if (existsSync(oldClientJs)) {
          cpSync(oldClientJs, join(newDir, "package/lib/client.js"));
          if (existsSync(oldClientMap))
            cpSync(oldClientMap, join(newDir, "package/lib/client.js.map"));
        }
        await tar.c({ gzip: true, file: staged, cwd: newDir, portable: true }, ["package"]);
      } finally {
        removePath(stage);
      }
    }
    renameSync(staged, dest);
  } finally {
    removePath(publish);
  }
}

async function runWrite(forceRuntime: boolean): Promise<void> {
  const version = readFrontendVersion();
  if (!existsSync(HARNESS_DIST_NPM)) {
    throw new Error(
      `sync-tarballs: missing ${HARNESS_DIST_NPM}; run "vp run upstream:prepare" first`,
    );
  }
  for (const { name: pkg, mode } of alignmentPackages()) {
    const file = tarballFilename(pkg, version);
    const src = join(HARNESS_DIST_NPM, file);
    if (!existsSync(src)) {
      throw new Error(`sync-tarballs: missing ${file} in ${HARNESS_DIST_NPM}`);
    }
    const dest = join(TARBALLS_DIR, file);
    await publishArchive(src, dest, dest, forceRuntime ? "runtime" : mode);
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

  assertArchiveSet(tarballs, version);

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
