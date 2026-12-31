// Regression fixture only: never run these edits against a live checkout.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, renameSync, existsSync, globSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

// Read-only: both isolated fixtures need the same Host behavior before applying protocol updates.
export function reviewedCua(frontend, to) {
  assert.equal(to, "a27af8b2726eccfcbdbffc1c79b5100248bb81bc");
  const ports = new Map();
  for (const name of [
    "access",
    "application-access",
    "config",
    "first-use",
    "index",
    "permission-store",
    "skill",
    "system-input",
  ]) {
    const path = `src/${name}.ts`;
    const text = readFileSync(
      join(frontend, "dsh-packages/experimental/cua", path),
      "utf8",
    ).replaceAll("\r\n", "\n");
    assert.equal(
      text,
      execFileSync("git", ["show", `${to}:packages/computer-use/cua/${path}`], {
        cwd: join(frontend, "../deepseek-harness"),
        encoding: "utf8",
      }),
      path,
    );
    ports.set(path, text);
  }
  return ports;
}

export function stageReviewed({ cwd, root, repo, to, revision, cli }) {
  assert.equal(revision, "4e3b1f0ce48118edb4d59280ca1a92e3517f70c6");
  assert.equal(to, "a27af8b2726eccfcbdbffc1c79b5100248bb81bc");
  assert.ok(
    root.startsWith(join(tmpdir(), "dsh-history-")) &&
      cwd === join(root, "frontend") &&
      cwd !== join(repo, "frontend"),
  );
  const invoke = (...args) =>
    execFileSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8" });
  const confirm = (...args) => {
    const digest = invoke(...args).match(/confirmation: ([0-9a-f]{64})/);
    assert.ok(digest);
    return invoke(...args, "--apply", digest[1]);
  };
  assert.equal(confirm("aliases", to).match(/retired alias:/g)?.length, 14);
  const edit = (relative, pattern, count) => {
    const file = join(cwd, relative);
    const text = readFileSync(file, "utf8");
    assert.equal(text.match(pattern)?.length, count, relative);
    writeFileSync(file, text.replace(pattern, ""));
  };
  for (const path of ["package.json", "dsh-packages/experimental/liveshare/package.json"])
    edit(path, /^    "@deepseek-ai\/dsh-client-ui-workflow-run-vue": "workspace:\*",\n/gm, 1);
  edit(
    "tsconfig.client.json",
    /^      "@deepseek-ai\/dsh-client-ui-workflow-run-vue(?:\/client|\/src\/\*)?": \[\n        "\.\/dsh-packages\/client\/ui-workflow-run\/src\/[^"\n]+"\n      \],\n/gm,
    3,
  );
  edit(
    "dsh-packages/bundle/web-app/vue-client.patch.yml",
    /^- id: ui-workflow-run\n  disabled: true\n|^    - id: ui-workflow-run-vue\n      name: "@deepseek-ai\/dsh-client-ui-workflow-run-vue"\n/gm,
    2,
  );
  edit(
    "dsh-packages/extensions/cordis-client-runner/src/client/slot-catalog.ts",
    /^      'client-ui-workflow-run WorkflowRunPanel key [^\n]+\n/gm,
    1,
  );
  const focus = "apps/web/tests/focus-rings.e2e.ts";
  const source = readFileSync(join(repo, "frontend", focus), "utf8").replaceAll("\r\n", "\n");
  assert.equal(
    createHash("sha1")
      .update(`blob ${Buffer.byteLength(source)}\0`)
      .update(source)
      .digest("hex"),
    "d8f47e36d0accb51ccd08cac209aa8761ba52878",
    "Re-review browser test migration",
  );
  writeFileSync(join(cwd, focus), source);
  const directory = "client/ui-workflow-run";
  const pkg = join(cwd, "dsh-packages", directory);
  // Keep the temporary install links outside the source backup, never follow them.
  renameSync(join(pkg, "node_modules"), join(root, "old-workflow-modules"));
  const result = confirm("retire", directory, to);
  assert.ok(
    !existsSync(pkg) &&
      existsSync(join(result.trim().replace(/^Retained backup: /, ""), "package.json")),
  );
  process.stdout.write(
    "Reviewed fixture: 14 aliases, 6 external files, Workflow Run backup verified.\n",
  );
  const hostDir = "experimental/client-ui-exec-host";
  const host = join(cwd, "dsh-packages", hostDir);
  const manifest = join(host, "package.json");
  const local = JSON.parse(readFileSync(manifest, "utf8"));
  assert.equal(local.dependencies["@deepseek-ai/dsh-tool-exec-host"], "catalog:dsh");
  delete local.dependencies["@deepseek-ai/dsh-tool-exec-host"];
  for (const name of ["@deepseek-ai/dsh-atomic-write", "@deepseek-ai/schemastery"]) {
    assert.equal(local.dependencies[name], undefined);
    local.dependencies[name] = "catalog:dsh";
  }
  assert.equal(local.peerDependencies["@deepseek-ai/dsh-error"], local.version);
  local.peerDependencies["@deepseek-ai/dsh-error"] = "catalog:dsh";
  // Do not prefill the seven imports owned by the production split plan.
  assert.equal(local.dependencies["@deepseek-ai/dsh-exec-host-policy"], undefined);
  writeFileSync(manifest, JSON.stringify(local, null, 2) + "\n");
  for (const file of ["cordis.patch.yml", "src/index.ts", "src/types.ts", "src/workspaces.ts"]) {
    const official = execFileSync("git", ["show", `${to}:packages/${hostDir}/${file}`], {
      cwd: join(root, "deepseek-harness"),
    });
    const reviewed = readFileSync(
      join(repo, "frontend/dsh-packages", hostDir, file),
      "utf8",
    ).replaceAll("\r\n", "\n");
    assert.equal(official.toString(), reviewed, `Re-review ExecHost ${file}`);
    writeFileSync(join(host, file), official);
  }
  for (const file of ["cordis.patch.yml", "package.json", "src/index.ts"]) {
    assert.ok(
      !readFileSync(join(host, file), "utf8").includes("@deepseek-ai/dsh-tool-exec-host"),
      `Retired ExecHost reference: ${file}`,
    );
  }
  process.stdout.write("Reviewed fixture: ExecHost Host sources and plugin patch match target.\n");
  // These APIs split local, remote and listed working directories. A renamed import
  // alone would change behavior. Reuse the reviewed ports, never a compatibility shim.
  const cua = reviewedCua(join(repo, "frontend"), to);
  for (const [path, text] of cua) {
    const dest = join(cwd, "dsh-packages/experimental/cua", path);
    if (path === "src/access.ts")
      assert.ok(
        readFileSync(dest, "utf8").includes("@deepseek-ai/dsh-ptc-runtime-node/configuration"),
      );
    writeFileSync(dest, text);
  }
  // Keep the Vue settings and subscriptions paired with the retired provider schema.
  const translationDir = "dsh-packages/experimental/client-ui-cot-translation";
  const translationHash = createHash("sha256");
  const translationPorts = [
    "src/client/TranslationBody.tsx",
    "src/client/TranslationSettings.tsx",
    "src/client/mount.ts",
    "tests/mount.client.spec.ts",
    "tests/preferences-form.client.spec.tsx",
  ].map((file) => {
    const text = readFileSync(join(repo, "frontend", translationDir, file), "utf8").replaceAll(
      "\r\n",
      "\n",
    );
    translationHash.update(file + "\0" + text + "\0");
    return { file, text };
  });
  assert.equal(
    translationHash.digest("hex"),
    "768d95723f0d48e942008ceeb39814d93dd3c252ac1ae65e27c655c10c84cec7",
    "Re-review Vue translation ports",
  );
  for (const { file, text } of translationPorts)
    writeFileSync(join(cwd, translationDir, file), text);
  // The new controller needs a Vue retention callback and matching tab hosts.
  const sidebarHash = createHash("sha256");
  const sidebarPorts = [
    "ui-sidebar-right/src/client/index.ts",
    "ui-sidebar-right/src/client/contract/slots.ts",
    "ui-sidebar-right/src/client/shell/RightbarRoot.tsx",
    "ui-sidebar-right/src/client/shell/SidebarRight.tsx",
    "ui-sidebar-right/tests/focus.client.spec.ts",
    "ui-sidebar-right/tests/service.client.spec.ts",
    "ui-sidebar-right/tests/apply.client.spec.ts",
    "ui-sidebar-right/tests/seat.client.spec.tsx",
    "ui-sidebar-right/tests/rightbar-root.client.spec.tsx",
    "ui-dockkit/src/client/components/DockSurface.ts",
    "ui-dockkit/src/client/components/TabLayout.ts",
    // Replace the browser-only pointer exception together with its Vue gesture owner.
    "ui-dockkit/src/client/components/pointer.ts",
    "ui-dockkit/src/client/components/dockkit.module.css",
    "ui-sidebar-browser/src/client/view/Browser.module.css",
    "ui-dockkit/tests/pointer.client.spec.ts",
    "ui-dockkit/src/client/contract/adapter.ts",
  ].map((file) => {
    const path = join("dsh-packages/client", file);
    const text = readFileSync(join(repo, "frontend", path), "utf8").replaceAll("\r\n", "\n");
    sidebarHash.update(file + "\0" + text + "\0");
    return { path, text };
  });
  assert.equal(
    sidebarHash.digest("hex"),
    "0ab483e1dee93d405cd312db82091eea7f828a1aa90b27f963f2be58ae4a381a",
    "Re-review Vue sidebar ports",
  );
  for (const { path, text } of sidebarPorts) writeFileSync(join(cwd, path), text);
  // Keep the Vue surface while exposing the newly imported Dockkit contract types.
  const dockEntry = "dsh-packages/client/ui-dockkit/src/client/index.ts";
  const dockFile = join(cwd, dockEntry);
  const dockText = readFileSync(dockFile, "utf8").replace(
    "SplitNode, TabId, TabRecord,",
    "SplitNode, TabId, TabNavigation, TabOpenMode, TabRecord,",
  );
  assert.equal(
    dockText,
    readFileSync(join(repo, "frontend", dockEntry), "utf8").replaceAll("\r\n", "\n"),
  );
  writeFileSync(dockFile, dockText);
  const consumers = {
    "client/ui-chat/src/client/apply.ts":
      "a95a20af1b069669fffe4eb2e87415f8113a633cc7a8b1e1a3ab95190d3f4c0c",
    "client/ui-open-in-app/src/client/index.ts":
      "697bf37b267f785dad912e752dac848683ddd6ebaef6431612884945eecc10ef",
    "client/ui-reference/src/client/index.ts":
      "fea1b9e8483661c9114115eb628604d59f6a98d9aac7677298ebdb974ecca352",
  };
  const workspacePorts = {
    "client/ui-tool/src/client/tool/ToolCallTree.tsx":
      "4be6a5556fe1ef284d9be3eae57f3f648cdd149188e809595f25d9a374983fb4",
    "client/ui-tool/src/client/tool/toolviews/read-family-row.tsx":
      "fab86204915fc4cf860a5bb00cb295bb3d722c0c44f8ca370965e226fa84fd3a",
    "client/ui-tool/src/client/tool/toolviews/read-row.tsx":
      "b3e9c7ad5e154a09947942e861287bb6b5dc107d73a791ec700fca63d8c7d5cb",
    "client/ui-tool/src/client/tool/toolviews/read-image-row.tsx":
      "44a9ded284ae27c4089b1e19f186cb48af007f2da02c01194d20d5fcbb332265",
    "client/ui-tool/src/client/tool/toolviews/file-mutation-row.tsx":
      "cc39f97063344785719bed4aa8eaf1c5c0cda68af04ada606f225692eafce77e",
    "client/ui-tool/src/client/tool/toolviews/office-row.tsx":
      "3f62901d46b2f7dda95aef446b3d80ce4450fec5b2794691bf245284e1b88266",
    "client/ui-settings-account/src/client/index.ts":
      "50ba408ead32f4b6388082bdad09cc2c470b5844302f4935cb5ebf978752ffa6",
    "vue-ui/primitives/src/ReferenceIcon.tsx":
      "1cbd96dc49adb350a9b6cacfcf1d9e5d902833e28d26f63b1f96cf4574ef8a09",
    "client/ui-input-trigger/src/client/MenuView.tsx":
      "f62caa35b5b2991756e8635d70ee879cfb7259628d51bf31c40ee8e90286a25e",
    "client/ui-input-trigger/src/client/index.ts":
      "70b25016742cb97dfa4643dded9fb90258aaa0da205a946efeaf7068b0c7e32c",
    "client/ui-input-trigger/src/client/slots.ts":
      "a4178b2bbf9b6cd21de71ba20ce1c18f7d5928635d8cebef3a8b62fa10c956c6",
    "client/ui-file-actions/src/client/context-menus.tsx":
      "1726aa8ba51857d5bcdf4864f3990039bc8e2da51deb679552168db399a0d17a",
    "client/ui-open-in-app/src/client/context-menus.tsx":
      "7661706108081196b8781f154a20e52db48de541d414d6c4b952fd7a25079dac",
    "client/ui-sidebar-documentpreview/src/client/html/index.ts":
      "b203573e1f8efb9e635b74e7fd5a16236006cdffa7eb7f18b8944d0858d1ccb4",
    "client/ui-sidebar-files/src/client/face.ts":
      "186d34d81bd4aaed5e5b4299aee5a493248a531ca0357b1508c4cee0a271b739",
    "client/ui-sidebar-files/src/client/index.ts":
      "ffce0341d072ff7ec96c0a8975e2a0dabd995a1f39cfb44ace8128b53df94b23",
  };
  const preview = join(cwd, "dsh-packages/client/ui-sidebar-documentpreview/src/client/index.ts");
  // The historical toolbar has no PDF notice component. Port only the workspace API.
  const office = join(
    cwd,
    "dsh-packages/client/ui-sidebar-documentpreview/src/client/office/index.ts",
  );
  const officeText = readFileSync(office, "utf8")
    .replaceAll("\r\n", "\n")
    .replaceAll("file.sessionId, file.path, {", "file.sessionId, { path: file.path }, {")
    .replace(
      "stat(file.sessionId, file.path, signal)",
      "stat(file.sessionId, { path: file.path }, signal)",
    )
    .replace(
      "'remote.officeKit', 'remote.workspaceFiles'",
      "'remote:officeKit', 'remote:workspaceFiles'",
    );
  assert.equal(
    createHash("sha256").update(officeText).digest("hex"),
    "8ebd7d4580cd56bcd61a3ad4f643c03d2b5ee75a307f8bb4c52d48830c53010d",
  );
  writeFileSync(office, officeText);
  const previewText = readFileSync(preview, "utf8");
  assert.ok(previewText.includes("readBytes(file.sessionId, file.path, {}, signal)"));
  writeFileSync(
    preview,
    previewText
      .replace("import { createReadPage }", "import { createReadPage, locationOf }")
      .replace(
        "readBytes(file.sessionId, file.path, {}, signal)",
        "readBytes(file.sessionId, locationOf(file), {}, signal)",
      )
      .replace("'remote.workspaceFiles'", "'remote:workspaceFiles'"),
  );
  for (const [file, digest] of Object.entries({ ...consumers, ...workspacePorts })) {
    const dest = join(cwd, "dsh-packages", file);
    const retired = file.startsWith("experimental/")
      ? "@deepseek-ai/dsh-ptc-runtime-node/configuration"
      : "@deepseek-ai/dsh-api-session-controller/client/directories";
    assert.ok(existsSync(dest), file);
    if (Object.hasOwn(consumers, file))
      assert.ok(readFileSync(dest, "utf8").includes(retired), file);
    const port = readFileSync(join(repo, "frontend/dsh-packages", file), "utf8").replaceAll(
      "\r\n",
      "\n",
    );
    assert.equal(createHash("sha256").update(port).digest("hex"), digest, `Re-review ${file}`);
    assert.ok(!port.includes(retired), file);
    writeFileSync(dest, port);
  }
  process.stdout.write(
    `Reviewed fixture: migrated ${Object.keys(consumers).length} client removed-export consumers and ${cua.size} CUA Host files.\n`,
  );
  stageCodeViewer(cwd, repo);
  stageGreeting(cwd, repo);
  // Keep the historical rule set; bring over only digest-scoped mirror overrides.
  const lint = "internal/lint-configs/oxlint-config/src/index.ts";
  const boundary = "const INTERNAL_PACKAGE_GROUPS";
  const historical = readFileSync(join(cwd, lint), "utf8");
  assert.ok(historical.includes(boundary));
  const prefix = readFileSync(join(repo, "frontend", lint), "utf8")
    .replaceAll("\r\n", "\n")
    .split(boundary)[0];
  const vite = readFileSync(join(repo, "frontend/vite.config.ts"), "utf8").replaceAll("\r\n", "\n");
  assert.equal(
    createHash("sha256").update(prefix).digest("hex"),
    "c33c30dfdc325072d12d6fb5147adc254e5022732b0ab0952a6c33342e1a4df2",
  );
  assert.equal(
    createHash("sha256").update(vite).digest("hex"),
    "ec142f53a325a55901415c8c5c781a6764fd2d53fe94d932e03d8c4d0ba9dfc8",
  );
  writeFileSync(join(cwd, lint), prefix + historical.slice(historical.indexOf(boundary)));
  writeFileSync(join(cwd, "vite.config.ts"), vite);
  const trigger = join(cwd, "dsh-packages/client/ui-input-trigger");
  const triggerManifest = join(trigger, "package.json");
  const menu = JSON.parse(readFileSync(triggerManifest, "utf8"));
  const service = "@deepseek-ai/dsh-client-input-trigger";
  assert.equal(menu.devDependencies[service], undefined);
  menu.devDependencies[service] = "catalog:dsh";
  menu.dsh.client.inject.unshift(service);
  writeFileSync(triggerManifest, JSON.stringify(menu, null, 2) + "\n");
  for (const file of [
    "client/contract.ts",
    "client/controller.ts",
    "client/service.ts",
    "core/contract.ts",
    "core/detect.ts",
    "core/menu.ts",
    "types.ts",
  ]) {
    const backup = join(root, "retired-trigger", file);
    mkdirSync(dirname(backup), { recursive: true });
    renameSync(join(trigger, "src", file), backup);
  }
  // Only Vue-specific consumers. Official styles, retry settings and locale follow via overlays.
  const workspace = "dsh-packages/client/ui-workspace";
  const digestSearch = createHash("sha256");
  const searchFiles = [
    "EditProjectDialog.tsx",
    "WorkspacePicker.tsx",
    "contract/slots.ts",
    "index.ts",
    "navigation.ts",
    "rows/Rows.tsx",
    "rows/SearchResultItem.tsx",
    "rows/WorkspaceBrowser.tsx",
    "rows/WorkspaceDialogs.tsx",
  ].map((name) => {
    const file = `src/client/${name}`;
    const contents = readFileSync(join(repo, "frontend", workspace, file), "utf8").replaceAll(
      "\r\n",
      "\n",
    );
    digestSearch.update(file + "\0" + contents + "\0");
    return { file, contents };
  });
  assert.equal(
    digestSearch.digest("hex"),
    "701a16965871d6bec32b8040a4a34b32804f04910d02f5ddcbae8032434e0168",
    "Re-review workspace search consumers",
  );
  for (const { file, contents } of searchFiles) writeFileSync(join(cwd, workspace, file), contents);
  const config = join(cwd, "tsconfig.client.json");
  let text = readFileSync(config, "utf8");
  const original = JSON.parse(text);
  const retiredAlias = "@deepseek-ai/dsh-client-ui-input-trigger-vue/types";
  assert.ok(Object.hasOwn(original.compilerOptions.paths, retiredAlias));
  delete original.compilerOptions.paths[retiredAlias];
  text = text.replace(
    /      "@deepseek-ai\/dsh-client-ui-input-trigger-vue\/types": \[\n[^\n]+\n      \],\n/,
    "",
  );
  const current = JSON.parse(readFileSync(join(repo, "frontend/tsconfig.client.json"), "utf8"));
  const additions = Object.entries(current.compilerOptions.paths).filter(([key]) =>
    /^@deepseek-ai\/dsh-client-ui-((layout-vue|action-cards-vue|plugin-manager|plugin-recommendations-vue)\/client|code-viewer-vue(\/client|\/src\/\*)?)$/.test(
      key,
    ),
  );
  assert.equal(additions.length, 7);
  for (const [key] of additions) assert.ok(!Object.hasOwn(original.compilerOptions.paths, key));
  const block = JSON.stringify(Object.fromEntries(additions), null, 2)
    .slice(2, -2)
    .replace(/^/gm, "    ");
  text = text
    .replace('"paths": {', `"paths": {\n${block},`)
    .replace('    "dsh-packages/client/ui-plugin-recommendations/**",\n', "")
    .replace(
      '    {\n      "path": "./dsh-packages/client/ui-plugin-recommendations"\n    },\n',
      "",
    );
  const updated = JSON.parse(text);
  assert.deepEqual(updated.include, original.include);
  assert.equal(updated.exclude.length, original.exclude.length - 1);
  assert.equal(updated.references.length, original.references.length - 1);
  assert.deepEqual(updated.compilerOptions.paths, {
    ...original.compilerOptions.paths,
    ...Object.fromEntries(additions),
  });
  writeFileSync(config, text);
  const theme = join(cwd, "dsh-packages/client/ui-theme/tsconfig.json");
  const graph = JSON.parse(readFileSync(theme, "utf8"));
  assert.equal(graph.references, undefined);
  graph.references = [{ path: "../ui-renderer-vue" }];
  writeFileSync(theme, JSON.stringify(graph, null, 2) + "\n");
}

function stageGreeting(cwd, repo) {
  const account = "dsh-packages/client/ui-settings-account";
  const greeting = join(account, "src/client/HeroGreeting.ts");
  const text = readFileSync(join(repo, "frontend", greeting), "utf8").replaceAll("\r\n", "\n");
  assert.equal(
    createHash("sha256").update(text).digest("hex"),
    "65d72383ebe3e3c81b8fbd6d071d078810d4092955e119f28f067c64d5593ca3",
  );
  writeFileSync(join(cwd, greeting), text, { flag: "wx" });
  const manifest = join(cwd, account, "package.json");
  const pkg = JSON.parse(readFileSync(manifest, "utf8"));
  const conversation = "@deepseek-ai/dsh-client-ui-conversation-vue";
  assert.equal(pkg.devDependencies[conversation], undefined);
  pkg.devDependencies[conversation] = "workspace:*";
  const inject = pkg.dsh.client.inject;
  const chat = inject.indexOf("@deepseek-ai/dsh-client-ui-chat-vue");
  assert.ok(chat >= 0 && !inject.includes(conversation));
  inject.splice(chat + 1, 0, conversation);
  writeFileSync(manifest, JSON.stringify(pkg, null, 2) + "\n");
  const dir = join(cwd, "dsh-packages/client/ui-conversation/src/client");
  for (const file of ["apply.ts", "contract/slots.ts"]) {
    const path = join(dir, file);
    const lines = readFileSync(path, "utf8").split("\n");
    const slot =
      file === "apply.ts"
        ? "{ kind: 'hoc', scope: 'root', inline: true },"
        : "{ kind: 'hoc'; scope: 'root'; inline: true }";
    const anchors = lines.filter((line) => line.includes("'conversation.hero.brand.mark':"));
    assert.equal(anchors.length, file === "apply.ts" ? 1 : 2);
    for (const anchor of anchors)
      lines.splice(
        lines.indexOf(anchor) + 1,
        0,
        anchor.slice(0, anchor.indexOf("'")) + "'conversation.hero.headline': " + slot,
      );
    writeFileSync(path, lines.join("\n"));
  }
  const hero = join(dir, "skeleton/EmptyHero.tsx");
  const source = readFileSync(hero, "utf8");
  const fallback = "h('span', null, [t.value('hero.headline')])";
  assert.equal(source.split(fallback).length, 2);
  writeFileSync(
    hero,
    source.replace(
      fallback,
      `renderSlot.value('conversation.hero.headline', {}, { children: ${fallback} })`,
    ),
  );
}

function stageCodeViewer(cwd, repo) {
  const dir = "dsh-packages/client/ui-code-viewer";
  const source = join(repo, "frontend", dir);
  assert.ok(!existsSync(join(cwd, dir)));
  const hash = createHash("sha256");
  const files = globSync(
    ["src/**/*.*", "locale/*.json", "package.json", "tsconfig.json", "vite.config.ts"],
    { cwd: source },
  )
    .map((f) => f.replaceAll("\\", "/"))
    .toSorted();
  const contents = files.map((file) => {
    const text = readFileSync(join(source, file), "utf8").replaceAll("\r\n", "\n");
    hash.update(file + "\0" + text + "\0");
    return { file, text };
  });
  assert.equal(
    hash.digest("hex"),
    "454631e814fa216120becfa592c4f3101a27fe740e8d797797cd7e11e08bbb67",
    "Re-review Code Viewer sources",
  );
  for (const { file, text } of contents) {
    const dest = join(cwd, dir, file);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, text, { flag: "wx" });
  }
  const manifest = join(cwd, "package.json");
  const root = JSON.parse(readFileSync(manifest, "utf8"));
  const viewerManifest = join(cwd, dir, "package.json");
  const { name } = JSON.parse(readFileSync(viewerManifest, "utf8"));
  assert.equal(root.devDependencies[name], undefined);
  root.devDependencies[name] = "workspace:*";
  writeFileSync(manifest, JSON.stringify(root, null, 2) + "\n");
  const patch = join(cwd, "dsh-packages/bundle/web-app/vue-client.patch.yml");
  const updated = readFileSync(patch, "utf8")
    .replace("- id: ui-commands\n", "- id: ui-code-viewer\n  disabled: true\n- id: ui-commands\n")
    .replace(
      "    - id: ui-commands-vue\n",
      `    - id: ui-code-viewer-vue\n      name: "${name}"\n    - id: ui-commands-vue\n`,
    );
  assert.equal(
    createHash("sha256").update(updated).digest("hex"),
    "fe7ca2d9a6c98c2f07ac9665461a888c16b2b5dd8c859d86d2128b06fe86a514",
    "Re-review Vue bundle registration",
  );
  writeFileSync(patch, updated);
  process.stdout.write(`Reviewed fixture: ${name} registered with ${files.length} files.\n`);
}
