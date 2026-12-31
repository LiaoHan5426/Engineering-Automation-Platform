import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { extract } from "tar";
import { stageReviewed } from "./reviewed.mjs";
import { runReplaySuites } from "./replay-suites.mjs";
import { formatBaseline } from "../src/lock-format.ts";
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { mkdirSync, readdirSync, renameSync, globSync, lstatSync, constants } from "node:fs";
import { createHash } from "node:crypto";
import { create } from "tar";

const revision = process.argv[2];
const install = process.argv[3];
const hostTrial =
  process.argv[4] === "--trial" && process.argv[5] === "--host" && process.argv.length === 6;
assert.ok(
  (hostTrial ||
    process.argv.length <= 4 ||
    (process.argv.length === 5 && ["--reviewed", "--trial"].includes(process.argv[4]))) &&
    (install === undefined || install === "--offline" || install === "--prefer-offline"),
  "Usage: baseline:replay <SHA> [--offline | --prefer-offline] [--reviewed | --trial [--host]]",
);
assert.match(revision ?? "", /^[a-f0-9]{7,40}$/, "Expected a frontend commit SHA");
const repo = fileURLToPath(new URL("../../../../", import.meta.url));
const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
const from = git("rev-parse", `${revision}:deepseek-harness`);
const lock = JSON.parse(readFileSync(join(repo, "frontend/upstream-lock.json"), "utf8"));
const to = lock.importedCommit;
assert.notEqual(from, to);
assert.match(to, /^[a-f0-9]{40}$/);
assert.match(lock.migrationManifest, /^[\w-]+\.json$/);
const root = mkdtempSync(join(tmpdir(), "dsh-history-"));
const started = performance.now();
let previous = started;
function stage(name) {
  const now = performance.now();
  process.stdout.write(
    `Replay: ${name} (elapsed ${((now - started) / 1000).toFixed(1)}s, previous stage ${((now - previous) / 1000).toFixed(1)}s)\n`,
  );
  previous = now;
}
try {
  stage("extract historical frontend");
  const snapshot = join(root, "old.tar");
  git("archive", "-o", snapshot, revision, "frontend");
  await extract({
    file: snapshot,
    cwd: root,
    strict: true,
    filter: (_, entry) => ["Directory", "File"].includes(entry.type),
  });
  const cwd = join(root, "frontend");
  if (install) {
    stage("install frozen historical dependencies");
    const frozen = join(cwd, "pnpm-lock.yaml");
    const original = readFileSync(frozen);
    const result = spawnSync("vp", ["install", install, "--frozen-lockfile", "--ignore-scripts"], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    });
    if (result.error) throw result.error;
    assert.ok(
      original.equals(readFileSync(frozen)),
      "Installation changed the historical lockfile",
    );
    if (result.status !== 0) {
      // Never print registry URLs or package manager configuration.
      const output = result.stdout + "\n" + result.stderr;
      const code = output.match(/ERR_PNPM_[A-Z_]+/)?.[0] ?? `exit ${result.status}`;
      const archive = output.match(/[\w.-]+-\d+\.\d+\.\d+[\w.-]*\.tgz/g)?.at(-1);
      throw new Error(
        `Historical install failed before preview: ${code}${archive ? " " + archive : ""}`,
      );
    }
    process.stdout.write(`Historical ${install} install passed; lockfile unchanged.\n`);
  }
  stage("prepare isolated upstream and CLI");
  git(
    "clone",
    "--shared",
    "--no-checkout",
    "-q",
    join(repo, "deepseek-harness"),
    join(root, "deepseek-harness"),
  );
  const file = join(cwd, "upstream-lock.json");
  const baseline = formatBaseline(join(repo, "frontend/upstream-lock.json"), {
    ...lock,
    acceptedCommit: from,
    importedCommit: from,
    validatedCommit: from,
  });
  writeFileSync(file, baseline);
  copyFileSync(join(repo, "frontend", lock.migrationManifest), join(cwd, lock.migrationManifest));
  const tool = join(cwd, "internal/dsh-overrides");
  const cli = join(tool, "dist/cli.mjs");
  mkdirSync(join(tool, "dist"), { recursive: true });
  copyFileSync(new URL("../dist/cli.mjs", import.meta.url), cli);
  if (process.argv[4]) {
    stage("stage reviewed migrations");
    stageReviewed({ cwd, root, repo, to, cli, revision: git("rev-parse", revision) });
    // The historical package exports its TypeScript build preset directly, not the CLI bundle.
    for (const [name, digest] of Object.entries({
      "pack.client.ts": "3e71d3f69f79f9691ad65c5fe7f4bb4af5d6a724bba21f8a6638886d6688d716",
      "typert.ts": "df12be47f6df2b100c9bc2faf87725c3ac70c2cd006065e532b7cd6f9f63f384",
    })) {
      const path = join("internal/dsh-pack/src", name);
      const source = readFileSync(join(repo, "frontend", path), "utf8").replaceAll("\r\n", "\n");
      assert.equal(createHash("sha256").update(source).digest("hex"), digest, `Re-review ${path}`);
      writeFileSync(join(cwd, path), source, { flag: name === "typert.ts" ? "wx" : "w" });
    }
    if (hostTrial) {
      // Use the reviewed fresh-profile setup with the historical packer's direct execa dependency.
      const launcher = "internal/dsh-pack/src/dev-web.ts";
      const source = readFileSync(join(repo, "frontend", launcher), "utf8").replaceAll(
        "\r\n",
        "\n",
      );
      assert.equal(
        createHash("sha256").update(source).digest("hex"),
        "f135f9aab6efd3dd1b61657da735318ea5a73b04619f19ceb8ad30f6c0588fd9",
      );
      writeFileSync(
        join(cwd, launcher),
        source.replace(
          'import { execa } from "@eap/node-utils";',
          'import { execa } from "execa";',
        ),
      );
    }
    // The historical check:fast invokes the package bin rather than the trial entry.
    const help = execFileSync(process.execPath, [join(tool, "bin/dsh-overrides.mjs"), "--help"], {
      cwd,
      encoding: "utf8",
    });
    assert.equal(help, execFileSync(process.execPath, [cli, "--help"], { cwd, encoding: "utf8" }));
  }
  stage("preview upgrade");
  const result = spawnSync(process.execPath, [cli, "upgrade-baseline", "--tag", to, "--dry-run"], {
    cwd,
    stdio: "inherit",
  });
  assert.equal(readFileSync(file, "utf8"), baseline, "Preview changed the lock");
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
  if (process.argv[4] === "--trial" && result.status === 0) {
    stage("prepare trial checkout and archives");
    assert.equal(git("-C", "deepseek-harness", "rev-parse", "HEAD"), to);
    // Materialize the temporary no-checkout clone before staging ignored build outputs.
    git("-C", join(root, "deepseek-harness"), "checkout", "--detach", "-q", to);
    const packages = join(repo, "deepseek-harness/packages");
    const groups = globSync("*/*/lib/typert.host.js", { cwd: packages }).map(
      (f) => f.replaceAll("\\", "/").split("/lib/")[0],
    );
    assert.ok(groups.includes("experimental/client-ui-exec-host"));
    const tracked = new Set(
      git(
        "-C",
        "deepseek-harness",
        "ls-tree",
        "-r",
        "--name-only",
        to,
        "--",
        ...groups.map((group) => `packages/${group}/package.json`),
      ).split("\n"),
    );
    for (const group of groups) {
      if (!tracked.has(`packages/${group}/package.json`)) continue;
      const dest = join(root, "deepseek-harness/packages", group, "lib");
      mkdirSync(dest, { recursive: true });
      for (const name of [
        "typert.host.js",
        "typert.host.d.ts",
        "typert.remote-client.js",
        "typert.remote-client.d.ts",
        "typert.remote-client.d.ts.map",
      ]) {
        const src = join(packages, group, "lib", name);
        assert.ok(lstatSync(src).isFile(), src);
        copyFileSync(src, join(dest, name), constants.COPYFILE_EXCL);
      }
    }
    process.stdout.write(`Prepared ${tracked.size} Typert groups.\n`);
    const dist = join(root, "deepseek-harness/dist/npm");
    mkdirSync(dist, { recursive: true });
    const tarballs = join(cwd, "build-overrides/tarballs");
    const version = JSON.parse(readFileSync(join(repo, "frontend/package.json"), "utf8")).version;
    const prevVersion = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8")).version;
    for (const old of readdirSync(tarballs).filter((n) => n.endsWith(`-${prevVersion}.tgz`))) {
      const name = old.replace(`-${prevVersion}.tgz`, `-${version}.tgz`);
      copyFileSync(join(repo, "deepseek-harness/dist/npm", name), join(dist, name));
      if (!name.startsWith("deepseek-ai-dsh-client-ui-session-status-")) continue;
      const shipped = join(repo, "frontend/build-overrides/tarballs", name);
      assert.equal(
        createHash("sha256").update(readFileSync(shipped)).digest("hex"),
        "4dd525c958f7a29600fb057729998f2374340f92769f54cc6212a5b2d300100f",
      );
      const scratch = join(root, "reviewed-client");
      mkdirSync(scratch);
      await extract({ file: join(tarballs, old), cwd: scratch, strict: true });
      await extract({
        file: shipped,
        cwd: scratch,
        strict: true,
        filter: (path) => /^package\/lib\/client\.js(?:\.map)?$/.test(path),
      });
      await create({ file: join(tarballs, old), cwd: scratch, gzip: true }, ["package"]);
    }
    // A frozen, reviewed historical lock is valid for the original overrides only.
    // Never edit its integrity fields or disable pnpm's local dependency checks.
    const oldLock = join(cwd, "pnpm-lock.yaml");
    const backup = join(root, "historical-lock.yaml");
    const original = readFileSync(oldLock);
    assert.equal(
      createHash("sha1").update(`blob ${original.length}\0`).update(original).digest("hex"),
      "35986ac160e734a305154133f9feaf63629131ff",
    );
    renameSync(oldLock, backup);
    process.stdout.write(
      "Trial: preserved historical lock outside temporary workspace for fresh resolution.\n",
    );
    stage("apply isolated upgrade and validate");
    const trial = spawnSync(
      process.execPath,
      [
        cli,
        "upgrade-baseline",
        "--tag",
        to,
        "--apply",
        "--skip-build",
        install,
        "--ignore-scripts",
      ],
      { cwd, stdio: "inherit" },
    );
    if (trial.error) throw trial.error;
    const policy = JSON.parse(readFileSync(join(cwd, lock.migrationManifest), "utf8"));
    for (const batch of policy.splitBatches.filter((b) => b.from === from && b.to === to)) {
      for (const [path, names] of Object.entries(batch.testDependencies ?? {})) {
        const base = join(cwd, "dsh-packages", ...path.split("/").slice(0, 2));
        const pkg = JSON.parse(readFileSync(join(base, "package.json"), "utf8"));
        const resolver = createRequire(join(cwd, "dsh-packages", path));
        for (const name of names) {
          const declared = pkg.dependencies?.[name] ?? pkg.devDependencies?.[name];
          const linked = existsSync(join(base, "node_modules", name, "package.json"));
          let status = "resolved";
          try {
            resolver.resolve(name);
          } catch (error) {
            status = error.code;
          }
          process.stdout.write(
            `Trial dependency: ${name} catalog=${declared === "catalog:dsh"} installed=${linked} fresh=${status}\n`,
          );
          if (trial.status === 0) assert.equal(status, "resolved");
        }
      }
    }
    assert.ok(readFileSync(backup).equals(original));
    const state = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(state.acceptedCommit, from);
    assert.equal(state.validatedCommit, from);
    assert.equal(state.importedCommit, trial.status === 0 ? to : from);
    process.exitCode = trial.status ?? 1;
    if (trial.status === 0) {
      assert.equal(state.status, "pending-review");
      stage("verify viewer build and migrated Host tests");
      const viewer = "dsh-packages/client/ui-code-viewer";
      const specs = [
        `${viewer}/tests/bundle-split.client.spec.ts`,
        `${viewer}/tests/code-editor.client.spec.ts`,
        "dsh-packages/client/ui-dockkit/tests/pointer.client.spec.ts",
        "dsh-packages/client/ui-sidebar-right/tests/seat.client.spec.tsx",
        "dsh-packages/client/ui-sidebar-right/tests/rightbar-root.client.spec.tsx",
        "dsh-packages/client/ui-sidebar-right/tests/session-views.client.spec.ts",
        "dsh-packages/experimental/client-ui-exec-host/tests/workspace-loader-composition.spec.ts",
        "dsh-packages/experimental/cua/tests/progressive-disclosure.spec.ts",
        "dsh-packages/experimental/liveshare/tests/preset-surface.spec.ts",
        "dsh-packages/experimental/liveshare/tests/viewer-upload.spec.ts",
        "dsh-packages/experimental/liveshare/tests/rpc-channel-plugin.spec.ts",
      ];
      for (const path of [...specs, `${viewer}/lib/client.js`])
        assert.ok(readFileSync(join(cwd, path)).length, path);
      runReplaySuites(cwd, specs, join(cwd, "replay-results.json"));
      stage("build Web shell");
      const web = spawnSync(
        "vp",
        ["run", "--no-cache", "--filter", "@deepseek-ai/dsh-web-frontend", "build"],
        { cwd, stdio: "inherit" },
      );
      if (web.error) throw web.error;
      assert.equal(web.status, 0, "Historical Web build failed");
      assert.ok(readFileSync(join(cwd, "apps/web/dist/index.html"), "utf8").trim());
      process.stdout.write("Trial: Web shell built; Host acceptance still required.\n");
      if (hostTrial) {
        stage("verify Host in browser");
        const dir = join(cwd, "apps/web/tests/vue-smoke");
        mkdirSync(dir, { recursive: true });
        const smoke = join(dir, "product.mjs");
        writeFileSync(
          smoke,
          readFileSync(join(repo, "frontend/apps/web/tests/vue-smoke/product.mjs")),
          { flag: "wx" },
        );
        const browser = spawnSync(process.execPath, [smoke], {
          cwd,
          stdio: "inherit",
          env: { ...process.env, SMOKE_VIEWER: "1" },
        });
        if (browser.error) throw browser.error;
        assert.equal(browser.status, 0, "Historical Host browser check failed");
        process.stdout.write("Trial: Host browser check passed.\n");
      }
    }
  }
} finally {
  stage("clean temporary workspace");
  rmSync(root, { recursive: true, force: true });
  stage("cleanup complete");
}
