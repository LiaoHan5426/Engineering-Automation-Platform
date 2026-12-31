import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vite-plus/test";

test("a reviewed test deletion survives preview, conflicts and repeat application", async () => {
  const root = mkdtempSync(join(tmpdir(), "overlay-review-"));
  const upstream = join(root, "upstream");
  const pkg = "client/example";
  const path = `${pkg}/tests/obsolete.spec.ts`;
  const local = join(root, "dsh-packages", path);
  const lock = join(root, "lock.json");
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "-c",
        "commit.gpgSign=false",
        ...args,
      ],
      { cwd: upstream, encoding: "utf8" },
    ).trim();
  try {
    for (const base of [join(upstream, "packages"), join(root, "dsh-packages")]) {
      mkdirSync(join(base, pkg, "tests"), { recursive: true });
      writeFileSync(join(base, pkg, "package.json"), "{}\n");
      writeFileSync(join(base, path), "original\n");
    }
    git("init", "-q");
    git("add", "packages");
    git("commit", "-qm", "initial");
    const importedCommit = git("rev-parse", "HEAD");
    const before = git("rev-parse", `HEAD:packages/${path}`);
    git("rm", "-q", `packages/${path}`);
    git("commit", "-qm", "retire");
    writeFileSync(lock, JSON.stringify({ importedCommit, migrationManifest: "manifest.json" }));
    writeFileSync(
      join(root, "manifest.json"),
      JSON.stringify({ overlayAliases: {}, upgradeDispositions: [{ path, before, after: null }] }),
    );
    vi.doMock("../src/paths.ts", () => ({
      FRONTEND_ROOT: root,
      HARNESS_DIR: upstream,
      UPSTREAM_LOCK: lock,
    }));
    const { runOverlays } = await import("../src/overlay.ts");
    runOverlays([]);
    expect(existsSync(local)).toBe(true);
    for (const args of [
      ["--check", "--write"],
      ["--write", "--tag"],
      ["--write", "--from", "--details"],
      ["--write", "--chek"],
      ["--write", "--tag", "HEAD", "--tag", "HEAD"],
    ]) {
      expect(() => runOverlays(args)).toThrow("overlays:");
      expect(readFileSync(local, "utf8")).toBe("original\n");
    }
    expect(() => runOverlays([importedCommit, "HEAD", "--write"])).toThrow("read-only");
    expect(runOverlays([importedCommit, "HEAD", "--check"])).toBe(0);
    expect(existsSync(local)).toBe(true);
    // Import is not acceptance: the reviewed deletion must still be visible after import.
    writeFileSync(
      lock,
      JSON.stringify({
        acceptedCommit: importedCommit,
        importedCommit: git("rev-parse", "HEAD"),
        status: "pending-review",
        mirroredTestImports: { vitest: "./fixture.ts" },
        migrationManifest: "manifest.json",
      }),
    );
    writeFileSync(local, "vue adaptation\n");
    expect(() => runOverlays(["--write"])).toThrow(
      `overlay blockers: {"local divergence":1}\nlocal divergence: ${path}`,
    );
    expect(readFileSync(local, "utf8")).toBe("vue adaptation\n");
    writeFileSync(local, "original\n");
    runOverlays(["--write"]);
    expect(existsSync(local)).toBe(false);
    runOverlays(["--write"]);
    expect(existsSync(local)).toBe(false);
    writeFileSync(
      join(root, "manifest.json"),
      JSON.stringify({
        overlayAliases: {},
        upgradeDispositions: [{ path, before: null, after: before, restoreTest: true }],
      }),
    );
    const restore = ["--from", importedCommit, "--tag", importedCommit, "--write"];
    runOverlays(restore);
    expect(readFileSync(local, "utf8")).toBe("original\n");
    writeFileSync(local, "custom\n");
    expect(() => runOverlays(restore)).toThrow("local divergence");
    expect(readFileSync(local, "utf8")).toBe("custom\n");
    const tests = join(upstream, "packages", pkg, "tests");
    const asset = `${pkg}/assets/guide.md`;
    const guide = join(upstream, "packages", asset);
    const copy = join(root, "dsh-packages", asset);
    mkdirSync(join(guide, ".."), { recursive: true });
    writeFileSync(guide, "old\n");
    git("add", "packages");
    git("commit", "-qm", "old asset");
    const prior = git("rev-parse", "HEAD");
    writeFileSync(guide, "new\n");
    git("add", "packages");
    git("commit", "-qm", "new asset");
    const assetArgs = ["--from", prior, "--tag", git("rev-parse", "HEAD"), "--write"];
    const assetPolicy = (addIfMissing: boolean) =>
      writeFileSync(
        join(root, "manifest.json"),
        JSON.stringify({
          overlayAliases: {},
          upgradeDispositions: [
            {
              path: asset,
              before: git("rev-parse", `${prior}:packages/${asset}`),
              after: git("rev-parse", `HEAD:packages/${asset}`),
              addIfMissing,
            },
          ],
        }),
      );
    assetPolicy(false);
    expect(() => runOverlays(assetArgs)).toThrow("local divergence");
    assetPolicy(true);
    runOverlays(assetArgs);
    runOverlays(assetArgs);
    expect(readFileSync(copy, "utf8")).toBe("new\n");
    writeFileSync(copy, "custom\n");
    expect(() => runOverlays(assetArgs)).toThrow("local divergence");
    expect(readFileSync(copy, "utf8")).toBe("custom\n");
    const imports = join(upstream, "packages", pkg, "src/import");
    mkdirSync(imports, { recursive: true });
    writeFileSync(join(imports, "adapter.ts"), "export const version=1\n");
    mkdirSync(tests, { recursive: true });
    writeFileSync(join(tests, "obsolete.spec.ts"), "original\n");
    writeFileSync(join(tests, "fixture.ts"), "export const value=1\n");
    git("add", "packages");
    git("commit", "-qm", "base");
    const from = git("rev-parse", "HEAD");
    git("rm", "-q", `packages/${path}`);
    writeFileSync(join(imports, "adapter.ts"), "export const version=2\n");
    writeFileSync(join(imports, "kimi.ts"), "import './adapter.ts'\nimport './absent.ts'\n");
    writeFileSync(join(tests, "kimi.spec.ts"), "import '../src/import/kimi.ts'\n");
    writeFileSync(join(tests, "fixture.ts"), "export const value=2\n");
    writeFileSync(join(tests, "new.spec.ts"), `import './helper.ts'\n`);
    writeFileSync(join(tests, "mapped.spec.ts"), `import 'vitest'\n`);
    writeFileSync(join(tests, "helper.ts"), `import './missing.ts'\n`);
    git("add", "packages");
    git("commit", "-qm", "batch");
    const batch = (skipReactAdditions = false) =>
      writeFileSync(
        join(root, "manifest.json"),
        JSON.stringify({
          overlayAliases: {},
          upgradeDispositions: [],
          testBatches: [
            { from, to: git("rev-parse", "HEAD"), packages: [pkg], skipReactAdditions },
          ],
          sourceBatches: [{ from, to: git("rev-parse", "HEAD"), paths: [`${pkg}/src/import/`] }],
        }),
      );
    batch();
    const files = join(root, "dsh-packages", pkg, "tests");
    const localImports = join(files, "../src/import");
    mkdirSync(localImports, { recursive: true });
    writeFileSync(join(localImports, "adapter.ts"), "export const version=1\n");
    writeFileSync(join(files, "fixture.ts"), "export const value=1\n");
    const apply = ["--from", from, "--write"];
    const scoped = (paths: string[]) =>
      writeFileSync(
        join(root, "manifest.json"),
        JSON.stringify({
          overlayAliases: {},
          upgradeDispositions: [],
          testBatches: [{ from, to: git("rev-parse", "HEAD"), packages: [pkg], paths }],
        }),
      );
    scoped(["tests/fixture.ts"]);
    runOverlays(apply);
    expect(readFileSync(join(files, "fixture.ts"), "utf8")).toBe("export const value=2\n");
    expect(readFileSync(local, "utf8")).toBe("custom\n");
    expect(existsSync(join(files, "new.spec.ts"))).toBe(false);
    scoped(["tests/fixture.ts", "tests/mistyped/"]);
    expect(() => runOverlays(apply)).toThrow("No changed test in scope");
    scoped([]);
    expect(() => runOverlays(apply)).toThrow("Invalid test paths");
    writeFileSync(join(files, "fixture.ts"), "export const value=1\n");
    batch();
    expect(() => runOverlays(apply)).toThrow("local divergence");
    writeFileSync(local, "original\n");
    expect(() => runOverlays(apply)).toThrow("absent.ts");
    expect(() => runOverlays(["--from", from, "--check"])).toThrow("absent.ts");
    expect(existsSync(join(localImports, "kimi.ts"))).toBe(false);
    writeFileSync(join(imports, "kimi.ts"), "import './adapter.ts'\n");
    expect(existsSync(local)).toBe(true);
    writeFileSync(join(tests, "helper.ts"), "import 'react'\n");
    git("commit", "-qam", "react-only helper");
    batch(true);
    expect(() => runOverlays(apply)).toThrow("missing-import");
    expect(existsSync(local)).toBe(true);
    writeFileSync(join(tests, "react.spec.ts"), "import 'react-dom/client'\n");
    git("add", "packages");
    writeFileSync(join(tests, "helper.ts"), "export {}\n");
    git("commit", "-qam", "fix");
    runOverlays(apply);
    expect(existsSync(local)).toBe(true);
    batch();
    expect(() => runOverlays(apply)).toThrow("port-react");
    batch(true);
    writeFileSync(join(localImports, "adapter.ts"), "custom\n");
    expect(() => runOverlays(apply)).toThrow("local divergence");
    expect(existsSync(join(files, "kimi.spec.ts"))).toBe(false);
    writeFileSync(join(localImports, "adapter.ts"), "export const version=1\n");
    const raw = join(files, "mapped.spec.ts");
    writeFileSync(raw, "import 'vitest'\n");
    const port = join(files, "vue-only.spec.ts");
    writeFileSync(port, "export { fixture } from './obsolete.spec.ts'\n");
    expect(() => runOverlays(["--from", from, "--check"])).toThrow(
      /retained import: .*vue-only.spec.ts -> .*obsolete.spec.ts/,
    );
    expect(() => runOverlays(apply)).toThrow("retained import");
    expect(readFileSync(local, "utf8")).toBe("original\n");
    expect(existsSync(join(files, "new.spec.ts"))).toBe(false);
    writeFileSync(port, "// import './obsolete.spec.ts'\nimport './fixture.ts'\n");
    expect(() => runOverlays(["--from", from, "--check"])).not.toThrow();
    expect(readFileSync(raw, "utf8")).toBe("import 'vitest'\n");
    rmSync(raw);
    runOverlays(apply);
    runOverlays(apply);
    expect(existsSync(join(files, "react.spec.ts"))).toBe(false);
    expect(existsSync(local)).toBe(false);
    expect(readFileSync(join(files, "fixture.ts"), "utf8")).toBe("export const value=2\n");
    expect(existsSync(join(files, "new.spec.ts"))).toBe(true);
    expect(readFileSync(join(localImports, "adapter.ts"), "utf8")).toBe("export const version=2\n");
    expect(readFileSync(join(localImports, "kimi.ts"), "utf8")).toBe("import './adapter.ts'\n");
    expect(readFileSync(join(files, "mapped.spec.ts"), "utf8")).toBe(`import './fixture.ts'\n`);
    const beforeRemoval = git("rev-parse", "HEAD");
    git("rm", "-q", `packages/${pkg}/src/import/kimi.ts`);
    git("commit", "-qm", "retire source");
    writeFileSync(
      join(root, "manifest.json"),
      JSON.stringify({
        overlayAliases: {},
        upgradeDispositions: [],
        sourceBatches: [
          { from: beforeRemoval, to: git("rev-parse", "HEAD"), paths: [`${pkg}/src/import/`] },
        ],
      }),
    );
    expect(() => runOverlays(["--from", beforeRemoval, "--write"])).toThrow(
      "source removal requires explicit disposition",
    );
    expect(existsSync(join(localImports, "kimi.ts"))).toBe(true);
    const manifest = join(upstream, "packages", pkg, "package.json");
    writeFileSync(manifest, JSON.stringify({ name: "@deepseek-ai/dsh-example" }));
    git("commit", "-qam", "identify");
    const base = git("rev-parse", "HEAD");
    const moved = "client/moved";
    git("mv", `packages/${pkg}`, `packages/${moved}`);
    writeFileSync(
      join(upstream, "packages", moved, "tests", "fixture.ts"),
      "export const value=3\n",
    );
    writeFileSync(
      join(upstream, "packages", moved, "tests", "mapped.spec.ts"),
      `import 'vitest'\nexport {}\n`,
    );
    git("commit", "-qam", "move");
    const moveArgs = ["--from", base, "--write"];
    expect(() => runOverlays(moveArgs)).toThrow("client/example -> client/moved");
    writeFileSync(
      join(root, "manifest.json"),
      JSON.stringify({
        overlayAliases: { [pkg]: moved },
        upgradeDispositions: [],
        testBatches: [{ from: base, to: git("rev-parse", "HEAD"), packages: [pkg] }],
      }),
    );
    const mapped = join(files, "mapped.spec.ts");
    writeFileSync(mapped, `import './fixture.ts'\n// local\n`);
    expect(() => runOverlays(moveArgs)).toThrow("local divergence");
    writeFileSync(mapped, `import './fixture.ts'\n`);
    runOverlays(moveArgs);
    expect(readFileSync(mapped, "utf8")).toBe(`import './fixture.ts'\nexport {}\n`);
    expect(readFileSync(join(files, "fixture.ts"), "utf8")).toBe("export const value=3\n");
    const movedBase = git("rev-parse", "HEAD");
    writeFileSync(
      join(upstream, "packages", moved, "package.json"),
      JSON.stringify({ name: "@deepseek-ai/dsh-replacement" }),
    );
    git("commit", "-qam", "reuse");
    expect(() => runOverlays(["--from", movedBase, "--write"])).toThrow("package identity changed");
  } finally {
    vi.doUnmock("../src/paths.ts");
    rmSync(root, { recursive: true, force: true });
  }
}, 120000);
