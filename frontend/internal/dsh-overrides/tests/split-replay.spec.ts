import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parse } from "yaml";
import { expect, test, vi } from "vite-plus/test";
import { FRONTEND_ROOT, HARNESS_DIR, UPSTREAM_LOCK } from "../src/paths.ts";
import { readMigration } from "../src/policy.ts";

const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: FRONTEND_ROOT, encoding: "utf8" });

const revision = process.env.EAP_ARCHIVE_REPLAY;
test.skipIf(!revision)(
  "writes reviewed conversation splits and ExecHost test dependencies exactly once",
  async () => {
    if (!revision || !/^[a-f0-9]{7,40}$/.test(revision))
      throw new Error("Expected frontend commit SHA");
    const from = git("rev-parse", `${revision}:deepseek-harness`).trim();
    const to = JSON.parse(readFileSync(UPSTREAM_LOCK, "utf8")).importedCommit;
    const root = mkdtempSync(join(tmpdir(), "split-replay-"));
    const dir = "dsh-packages/client/ui-conversation";
    const manifest = join(root, dir, "package.json");
    const workspace = join(root, "pnpm-workspace.yaml");
    const lock = join(root, "upstream-lock.json");
    const deps = ["@deepseek-ai/dsh-client-commands", "@deepseek-ai/dsh-client-input-trigger"];
    try {
      mkdirSync(join(root, dir), { recursive: true });
      const original = git("show", `${revision}:frontend/${dir}/package.json`);
      const yaml = git("show", `${revision}:frontend/pnpm-workspace.yaml`);
      writeFileSync(manifest, original);
      const expectedPackages = new Map<string, object>();
      for (const name of ["ui-chat", "ui-reference", "ui-tool"]) {
        const consumerDir = `dsh-packages/client/${name}`;
        mkdirSync(join(root, consumerDir, "src/client"), { recursive: true });
        const file = join(root, consumerDir, "package.json");
        const raw = git("show", `${revision}:frontend/${consumerDir}/package.json`);
        writeFileSync(file, raw);
        const pkg = JSON.parse(raw);
        pkg.devDependencies["@deepseek-ai/dsh-working-directory"] = "catalog:dsh";
        if (name !== "ui-tool")
          pkg.devDependencies["@deepseek-ai/dsh-client-input-trigger"] = "catalog:dsh";
        expectedPackages.set(file, pkg);
      }
      for (const [pkg, suppliers] of Object.entries({
        "client/ui-commands": ["client-commands"],
        "client/ui-sidebar-browser": ["session"],
        "experimental/cua": ["tool-skill"],
        "experimental/liveshare": [
          "tool-registry-ptc",
          "tool-fs-search",
          "tool-web",
          "plugin-manager",
        ],
      })) {
        const path = `dsh-packages/${pkg}/package.json`;
        mkdirSync(join(root, path, ".."), { recursive: true });
        const raw = git("show", `${revision}:frontend/${path}`);
        const expectedPkg = JSON.parse(raw);
        // The upgrade retires Workflow before catalog planning.
        if (pkg === "experimental/liveshare")
          delete expectedPkg.devDependencies["@deepseek-ai/dsh-client-ui-workflow-run-vue"];
        writeFileSync(join(root, path), JSON.stringify(expectedPkg));
        for (const dep of suppliers)
          expectedPkg.devDependencies[`@deepseek-ai/dsh-${dep}`] = "catalog:dsh";
        expectedPackages.set(join(root, path), expectedPkg);
      }
      const chat = "dsh-packages/client/ui-chat/src/client/file-path.ts";
      writeFileSync(join(root, chat), git("show", `${revision}:frontend/${chat}`));
      const hostDir = "dsh-packages/experimental/client-ui-exec-host";
      const hostFile = join(root, hostDir, "package.json");
      mkdirSync(join(root, hostDir), { recursive: true });
      const host = JSON.parse(git("show", `${revision}:frontend/${hostDir}/package.json`));
      // Isolate declaration migration after the retired Host tool has been removed.
      delete host.dependencies["@deepseek-ai/dsh-tool-exec-host"];
      writeFileSync(hostFile, JSON.stringify(host));
      writeFileSync(workspace, yaml);
      writeFileSync(lock, JSON.stringify({ migrationManifest: "migration.json" }));
      writeFileSync(join(root, "migration.json"), JSON.stringify(readMigration()));
      vi.resetModules(); // Reload policy.ts against the isolated lock, not the parent workspace.
      vi.doMock("../src/paths.ts", () => ({
        FRONTEND_ROOT: root,
        HARNESS_DIR,
        WORKSPACE_YAML: workspace,
        UPSTREAM_LOCK: lock,
      }));
      const { syncCatalog } = await import("../src/catalog-delta.ts");
      const conflict = original.replace(
        '"devDependencies": {',
        '"devDependencies": {"@deepseek-ai/dsh-session":"0.0.1","@deepseek-ai/dsh-session":"catalog:dsh",',
      );
      expect(conflict).not.toBe(original);
      writeFileSync(manifest, conflict);
      expect(() => syncCatalog(from, to, true)).toThrow("Conflicting dependency");
      expect(readFileSync(manifest, "utf8")).toBe(conflict);
      expect(readFileSync(workspace, "utf8")).toBe(yaml);
      writeFileSync(manifest, original);
      const treeDir = "dsh-packages/client/ui-workspace";
      const tree = join(root, treeDir, "src/client/tree.ts");
      mkdirSync(join(root, treeDir, "src/client"), { recursive: true });
      writeFileSync(
        join(root, treeDir, "package.json"),
        git("show", `${revision}:frontend/${treeDir}/package.json`),
      );
      const priorTree = git("show", `${revision}:frontend/${treeDir}/src/client/tree.ts`);
      writeFileSync(tree, priorTree + "// local change\n");
      expect(syncCatalog(from, to, false)).toBe(1);
      writeFileSync(tree, priorTree);
      for (const file of [
        "client/ui-tool/src/client/tool/file-menu.ts",
        "client/ui-reference/src/client/context-menu.ts",
        "client/ui-open-in-app/src/client/session-open-with.ts",
      ]) {
        const local = join(root, "dsh-packages", file);
        mkdirSync(join(local, ".."), { recursive: true });
        writeFileSync(local, git("show", `${revision}:frontend/dsh-packages/${file}`));
      }
      const pending = new Map<string, Set<string>>();
      expect(syncCatalog(from, to, false, pending)).toBe(0);
      expect(pending.get("client/ui-commands/tests/popup.client.spec.ts")).toEqual(
        new Set(["@deepseek-ai/dsh-client-commands/client"]),
      );
      expect(pending.get("client/ui-sidebar-browser/tests/workspace.client.spec.ts")).toEqual(
        new Set(["@deepseek-ai/dsh-session/types"]),
      );
      expect(readFileSync(tree, "utf8")).toBe(priorTree);
      expect(pending.get("client/ui-tool/src/client/tool/file-menu.ts")).toEqual(
        new Set(["@deepseek-ai/dsh-working-directory/types"]),
      );
      expect(pending.get("client/ui-chat/src/client/file-path.ts")).toEqual(
        new Set(["@deepseek-ai/dsh-working-directory/types"]),
      );
      expect(pending.get("client/ui-conversation/src/client/contract/draft-editor.ts")).toEqual(
        new Set(["@deepseek-ai/dsh-client-input-trigger/client"]),
      );
      expect(pending.get("client/ui-conversation/src/client/contract/input.ts")).toEqual(
        new Set(["@deepseek-ai/dsh-client-input-trigger/client"]),
      );
      expect(pending.has("client/ui-conversation/src/client/index.ts")).toBe(false);
      expect(pending.get("computer-use/cua/tests/progressive-disclosure.spec.ts")).toEqual(
        new Set(["@deepseek-ai/dsh-tool-skill"]),
      );
      expect(pending.has("computer-use/cua/tests/skill.spec.ts")).toBe(false);
      const workspaceDeps = [
        "cordis-plugin-include",
        "cordis-plugin-loader",
        "dsh-exec-host-local",
        "dsh-llm",
        "dsh-sandbox-local",
        "dsh-sandbox-policy",
        "dsh-subprocess-local",
        "dsh-tool-fs",
        "dsh-tool-registry-native",
      ].map((n) => "@deepseek-ai/" + n);
      expect(
        pending.get("experimental/client-ui-exec-host/tests/workspace-loader-composition.spec.ts"),
      ).toEqual(
        new Set([
          ...workspaceDeps,
          ...[
            "agent",
            "brand",
            "session-projection",
            "system-prompt",
            "exec-host-policy",
            "tools",
          ].map((n) => "@deepseek-ai/dsh-" + n),
        ]),
      );
      expect(readFileSync(manifest, "utf8")).toBe(original);
      expect(readFileSync(workspace, "utf8")).toBe(yaml);
      expect(JSON.parse(readFileSync(hostFile, "utf8"))).toEqual(host);
      syncCatalog(from, to, true);
      const updated = readFileSync(manifest, "utf8");
      for (const [file, pkg] of expectedPackages)
        expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(pkg);
      const catalog = readFileSync(workspace, "utf8");
      expect(parse(catalog).catalogs.dsh).toMatchObject({
        "@deepseek-ai/cordis": "4.3.0",
        "@deepseek-ai/cordis-plugin-im-core": "5.1.0",
        "@deepseek-ai/schemastery": "3.21.0",
        "@deepseek-ai/cosmokit": "1.11.0",
        "@deepseek-ai/cordis-plugin-http": "1.7.0",
      });
      const expected = JSON.parse(original);
      for (const dep of deps) {
        expected.devDependencies[dep] = "catalog:dsh";
        expected.dsh.client.inject.push(dep);
        expect(parse(catalog).catalogs.dsh[dep]).toBeTruthy();
      }
      expect(JSON.parse(updated)).toEqual(expected);
      for (const name of workspaceDeps) host.devDependencies[name] = "catalog:dsh";
      for (const name of [
        "agent",
        "brand",
        "session-store",
        "session-projection",
        "system-prompt",
        "tools",
        "exec-host-policy",
      ]) {
        const dep = "@deepseek-ai/dsh-" + name;
        host[name === "exec-host-policy" ? "dependencies" : "devDependencies"][dep] = "catalog:dsh";
        expect(parse(catalog).catalogs.dsh[dep]).toBeTruthy();
      }
      expect(JSON.parse(readFileSync(hostFile, "utf8"))).toEqual(host);
      syncCatalog(from, to, true);
      expect(JSON.parse(readFileSync(hostFile, "utf8"))).toEqual(host);
      expect(readFileSync(manifest, "utf8")).toBe(updated);
      expect(readFileSync(workspace, "utf8")).toBe(catalog);
      const policy = JSON.parse(readFileSync(join(root, "migration.json"), "utf8"));
      const batch = policy.splitBatches.find(
        (item: { testDependencies?: unknown }) => item.testDependencies,
      );
      const forge = "experimental/client-ui-forge";
      const fixture = `${forge}/tests/client-fixtures.client.ts`;
      const forgeDir = join(root, "dsh-packages", forge);
      mkdirSync(forgeDir, { recursive: true });
      writeFileSync(
        join(forgeDir, "package.json"),
        JSON.stringify({ name: "@deepseek-ai/dsh-experimental-client-ui-forge-vue" }),
      );
      const supplier = "@deepseek-ai/dsh-experimental-forge";
      batch.testDependencies[fixture] = [supplier];
      writeFileSync(join(root, "migration.json"), JSON.stringify(policy));
      const delayed = new Map<string, Set<string>>();
      expect(syncCatalog(from, to, false, delayed)).toBe(0);
      expect(delayed.get(fixture)).toEqual(new Set([`${supplier}/types`]));
      batch.testDependencies["experimental/client-ui-exec-host/tests/host.spec.ts"].push(
        "@deepseek-ai/dsh-client-commands",
      );
      writeFileSync(join(root, "migration.json"), JSON.stringify(policy));
      expect(() => syncCatalog(from, to, true)).toThrow("Unverified test dependency");
      expect(readFileSync(workspace, "utf8")).toBe(catalog);
      expect(JSON.parse(readFileSync(hostFile, "utf8"))).toEqual(host);
    } finally {
      vi.doUnmock("../src/paths.ts");
      rmSync(root, { recursive: true, force: true });
    }
  },
  60000,
);
