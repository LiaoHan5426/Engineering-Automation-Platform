#!/usr/bin/env node
/**
 * Sync and validate `frontend/build-overrides/tarballs/` and `frontend/pnpm-workspace.yaml` overrides
 * against `deepseek-harness/dist/npm/` (following `dsh-desktop`'s `sync-vendored-runtime.mjs`).
 *
 * Usage:
 *   node build-overrides/scripts/sync-tarballs.mjs --write
 *   node build-overrides/scripts/sync-tarballs.mjs --check
 */
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as tar from "tar";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = resolve(SCRIPT_DIR, "../..");
const REPO_ROOT = resolve(FRONTEND_ROOT, "..");
const HARNESS_DIST_NPM = resolve(REPO_ROOT, "deepseek-harness/dist/npm");
const TARBALLS_DIR = resolve(FRONTEND_ROOT, "build-overrides/tarballs");
const WORKSPACE_YAML = resolve(FRONTEND_ROOT, "pnpm-workspace.yaml");
const VERSION = JSON.parse(readFileSync(resolve(FRONTEND_ROOT, "package.json"), "utf8")).version;

const WORKSPACE_OVERRIDES = [
  "@deepseek-ai/dsh-client-ui-primitives",
  "@deepseek-ai/dsh-client-ui-renderer",
  "@deepseek-ai/dsh-client-ui-slots",
  "@deepseek-ai/dsh-client-web",
  "@deepseek-ai/dsh-web-frontend",
];

/** Minimal runtime packages from `deepseek-harness/dist/npm/` needed to align with S2/S3. */
const RUNTIME_ALIGNMENT_PACKAGES = [
  "@deepseek-ai/dsh-api-gateway",
  "@deepseek-ai/dsh-api-remotes",
  "@deepseek-ai/dsh-client-modules",
  "@deepseek-ai/dsh-client-store",
  "@deepseek-ai/dsh-package-manifest",
];

const VENDOR_TARBALLS = {};

function tarballFilename(pkgName) {
  const unscoped = pkgName.slice("@deepseek-ai/".length);
  return `deepseek-ai-${unscoped}-${VERSION}.tgz`;
}

function packageNameFromTarball(filename) {
  for (const [pkgName, vendorFile] of Object.entries(VENDOR_TARBALLS)) {
    if (filename === vendorFile) return pkgName;
  }
  const suffix = `-${VERSION}.tgz`;
  if (!filename.startsWith("deepseek-ai-") || !filename.endsWith(suffix)) {
    throw new Error(`sync-tarballs: unexpected tarball filename ${JSON.stringify(filename)}`);
  }
  return `@deepseek-ai/${filename.slice("deepseek-ai-".length, -suffix.length)}`;
}

async function readEntryText(tgzPath, entryPath) {
  let found;
  await tar.t({
    file: tgzPath,
    onReadEntry(entry) {
      if (entry.path !== entryPath) {
        entry.resume();
        return;
      }
      const chunks = [];
      entry.on("data", (chunk) => chunks.push(chunk));
      entry.on("end", () => {
        found = Buffer.concat(chunks).toString("utf8");
      });
    },
  });
  return found;
}

async function replaceHostIndexFromUpstream(targetTgz, upstreamTgz) {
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

function buildOverridesBlock(tarballFiles) {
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
  const wsLines = [...WORKSPACE_OVERRIDES].sort().map((name) => `  "${name}": "workspace:*"`);
  const tgzLines = [...tarballFiles].sort().map((file) => {
    const name = packageNameFromTarball(file);
    return `  "${name}": "file:build-overrides/tarballs/${file}"`;
  });
  return [...nonDsh, ...wsLines, ...tgzLines].join("\n");
}

function splitWorkspaceYaml(text) {
  const normalized = text.replace(/\r\n/g, "\n");
  const ovIdx = normalized.indexOf("\noverrides:\n");
  const endMarker = "\n# pnpm 10+ blocks";
  const endIdx = normalized.indexOf(endMarker);
  if (ovIdx === -1 || endIdx === -1 || endIdx <= ovIdx) {
    throw new Error("sync-tarballs: pnpm-workspace.yaml must contain overrides: before the allowBuilds comment");
  }
  return {
    head: normalized.slice(0, ovIdx + "\noverrides:\n".length),
    overridesBody: normalized.slice(ovIdx + "\noverrides:\n".length, endIdx).trimEnd(),
    tail: normalized.slice(endIdx + 1),
  };
}

async function patchGatewayBindPeer(tgzPath) {
  const stage = mkdtempSync(join(tmpdir(), "dsh-gw-patch-"));
  try {
    const extractDir = join(stage, "ext");
    mkdirSync(extractDir, { recursive: true });
    await tar.x({ file: tgzPath, cwd: extractDir, strict: true });
    const indexPath = join(extractDir, "package/lib/index.js");
    const content = readFileSync(indexPath, "utf8");
    const oldFn = 'function bindPeer(websocket, peer) {\n\ttry {\n\t\treturn peer.ctx.effect(() => () => {\n\t\t\twebsocket.close(1001, "peer left");\n\t\t}, "api-gateway: Remote stream socket bound to its Peer");\n\t} catch {\n\t\twebsocket.close(1001, "peer left");\n\t\treturn;\n\t}\n}';
    const newFn = 'function bindPeer(websocket, peer) {\n\ttry {\n\t\tif (peer?.ctx !== void 0) {\n\t\t\treturn peer.ctx.effect(() => () => {\n\t\t\t\twebsocket.close(1001, "peer left");\n\t\t\t}, "api-gateway: Remote stream socket bound to its Peer");\n\t\t}\n\t\tif (peer?.signal !== void 0) {\n\t\t\tif (peer.signal.aborted) {\n\t\t\t\twebsocket.close(1001, "peer left");\n\t\t\t\treturn;\n\t\t\t}\n\t\t\tconst onAbort = () => websocket.close(1001, "peer left");\n\t\t\tpeer.signal.addEventListener("abort", onAbort, { once: true });\n\t\t\treturn () => peer.signal.removeEventListener("abort", onAbort);\n\t\t}\n\t\treturn () => {};\n\t} catch {\n\t\twebsocket.close(1001, "peer left");\n\t\treturn;\n\t}\n}';
    const oldUpgrade = 'handleUpgrade(req, socket, head, peer) {\n\t\tthis.server.handleUpgrade(req, socket, head, (websocket) => {';
    const newUpgrade = 'handleUpgrade(req, socket, head, peer) {\n\t\tif (peer === void 0) {\n\t\t\tconst ac = new AbortController();\n\t\t\tpeer = { signal: ac.signal, principal: { kind: "owner" }, interactions: "answer" };\n\t\t\tsocket.once("close", () => ac.abort());\n\t\t}\n\t\tthis.server.handleUpgrade(req, socket, head, (websocket) => {';
    let updated = content;
    if (updated.includes(oldFn)) {
      updated = updated.replace(oldFn, newFn);
    }
    if (updated.includes(oldUpgrade)) {
      updated = updated.replace(oldUpgrade, newUpgrade);
    }
    if (updated !== content) {
      writeFileSync(indexPath, updated, "utf8");
      await tar.c({ gzip: true, file: tgzPath, cwd: extractDir, portable: true }, ["package"]);
    }
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

async function syncRuntimeTarball(pkg, src, dest, forceRuntime) {
  if (forceRuntime || !existsSync(dest)) {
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

    // Preserve Vue client.js/map or staticLinked / Vue-compatible lib/
    const destClientJs = join(destDir, "package/lib/client.js");
    const destClientMap = join(destDir, "package/lib/client.js.map");
    const destIndexJs = join(destDir, "package/lib/index.js");
    const hasStaticLinked =
      existsSync(destIndexJs) && readFileSync(destIndexJs, "utf8").includes("__$dsh_client_module_manifest");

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

async function runWrite() {
  const forceRuntime = process.argv.includes("--force-runtime");
  if (!existsSync(HARNESS_DIST_NPM)) {
    throw new Error(`sync-tarballs: missing ${HARNESS_DIST_NPM}; run "vp run upstream:prepare" first`);
  }
  for (const pkg of RUNTIME_ALIGNMENT_PACKAGES) {
    const file = tarballFilename(pkg);
    const src = join(HARNESS_DIST_NPM, file);
    if (!existsSync(src)) {
      throw new Error(`sync-tarballs: missing ${file} in ${HARNESS_DIST_NPM}`);
    }
    const dest = join(TARBALLS_DIR, file);
    await syncRuntimeTarball(pkg, src, dest, forceRuntime);
    if (pkg === "@deepseek-ai/dsh-api-gateway") {
      await patchGatewayBindPeer(dest);
    }
  }

  const tarballs = readdirSync(TARBALLS_DIR).filter((f) => f.endsWith(".tgz")).sort();
  const fixedHybrid = [];
  for (const file of tarballs) {
    const tgzPath = join(TARBALLS_DIR, file);
    const indexJs = await readEntryText(tgzPath, "package/lib/index.js");
    if (indexJs !== undefined && indexJs.includes("@Remote")) {
      const upstreamTgz = join(HARNESS_DIST_NPM, file);
      if (!existsSync(upstreamTgz)) {
        throw new Error(`sync-tarballs: ${file} has un-downleveled @Remote in lib/index.js and no upstream tarball exists`);
      }
      await replaceHostIndexFromUpstream(tgzPath, upstreamTgz);
      fixedHybrid.push(file);
    }
  }

  const { head, tail } = splitWorkspaceYaml(readFileSync(WORKSPACE_YAML, "utf8"));
  const nextYaml = `${head}${buildOverridesBlock(tarballs)}\n\n${tail}`;
  writeFileSync(WORKSPACE_YAML, nextYaml, "utf8");
  console.log(JSON.stringify({
    mode: "write",
    version: VERSION,
    tarballCount: tarballs.length,
    workspaceOverrides: WORKSPACE_OVERRIDES.length,
    fixedHybridIndexCount: fixedHybrid.length,
    fixedHybrid,
  }, null, 2));
}

async function runCheck() {
  const tarballs = readdirSync(TARBALLS_DIR).filter((f) => f.endsWith(".tgz")).sort();
  const errors = [];

  for (const pkg of RUNTIME_ALIGNMENT_PACKAGES) {
    const file = tarballFilename(pkg);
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
  const expectedOverridesBody = buildOverridesBlock(tarballs);
  if (overridesBody !== expectedOverridesBody) {
    errors.push("pnpm-workspace.yaml overrides block is out of sync with build-overrides/tarballs (run `vp run tarballs:sync`)");
  }

  if (errors.length > 0) {
    console.error(JSON.stringify({ status: "failed", errors }, null, 2));
    process.exit(1);
  }
  console.log(JSON.stringify({
    status: "ok",
    version: VERSION,
    tarballCount: tarballs.length,
    workspaceOverrides: WORKSPACE_OVERRIDES.length,
  }, null, 2));
}

const mode = process.argv[2];
if (mode === "--write") {
  await runWrite();
} else if (mode === "--check") {
  await runCheck();
} else {
  throw new Error("usage: node build-overrides/scripts/sync-tarballs.mjs <--write|--check>");
}
