/**
 * Launch the Electron desktop shell (`deepseek-harness/apps/desktop`) loaded with
 * `frontend/`'s Vue web build (`apps/web/dist`), S3 Vue packages (`dsh-packages/`),
 * and S2 hybrid tarballs (`build-overrides/tarballs/`).
 *
 * Usage:
 *   vp run dev:desktop [--skip-build] [--prepare-only] [--headless-smoke]
 */
import {
  ensureDir,
  execGit,
  linkDir,
  loadFrontendEnv,
  dshPackageGroups,
  readJSON,
  removePath,
  resolveFrontendPaths,
} from "@eap/node-utils";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execa } from "@eap/node-utils";

const HERE = dirname(fileURLToPath(import.meta.url));
const { frontendRoot: FRONTEND_ROOT, harnessDir: HARNESS_ROOT } = resolveFrontendPaths(HERE);
const FRONTEND_DESKTOP = join(FRONTEND_ROOT, "apps/desktop");
const HARNESS_DESKTOP = join(HARNESS_ROOT, "apps/desktop");
const HARNESS_HOST = join(HARNESS_ROOT, "apps/desktop-host");
const FRONTEND_DSH = join(FRONTEND_ROOT, "node_modules/@deepseek-ai/dsh");
const DEV_BUILD_ROOT = join(FRONTEND_ROOT, "apps/desktop/.desktop-build/development-vue");
const PROJECT_DIR = join(DEV_BUILD_ROOT, "project");
const DESKTOP_APP_DIR = join(DEV_BUILD_ROOT, "desktop-app");

function discoverS3WorkspacePackages(): Record<string, string> {
  const map: Record<string, string> = {
    "@deepseek-ai/dsh-web-frontend": join(FRONTEND_ROOT, "apps/web"),
  };
  for (const category of dshPackageGroups(FRONTEND_ROOT)) {
    const baseDir = join(FRONTEND_ROOT, "dsh-packages", category);
    if (!existsSync(baseDir)) continue;
    for (const entry of readdirSync(baseDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const pkgDir = join(baseDir, entry.name);
      const pkgPath = join(pkgDir, "package.json");
      if (!existsSync(pkgPath)) continue;
      const pkg = readJSON<{ name?: string }>(pkgPath);
      if (pkg.name?.startsWith("@deepseek-ai/")) {
        map[pkg.name] = pkgDir;
      }
    }
  }
  return map;
}

function mirrorDeps(sourceRoot: string, destRoot: string): string[] {
  const names: string[] = [];
  if (!existsSync(sourceRoot)) return names;
  for (const entry of readdirSync(sourceRoot, { withFileTypes: true })) {
    if (entry.name === ".bin") continue;
    const src = join(sourceRoot, entry.name);
    if (entry.name.startsWith("@") && (entry.isDirectory() || entry.isSymbolicLink())) {
      mkdirSync(join(destRoot, entry.name), { recursive: true });
      for (const scoped of readdirSync(src, { withFileTypes: true })) {
        if (!scoped.isDirectory() && !scoped.isSymbolicLink()) continue;
        linkDir(join(src, scoped.name), join(destRoot, entry.name, scoped.name));
        names.push(`${entry.name}/${scoped.name}`);
      }
      continue;
    }
    if (entry.isDirectory() || entry.isSymbolicLink()) {
      linkDir(src, join(destRoot, entry.name));
      names.push(entry.name);
    }
  }
  return names;
}

/**
 * Copy a workspace package into `dest` without its `node_modules` directory so
 * Node ESM resolves its dependencies from the projected `PROJECT_DIR/node_modules`
 * (using frontend's overlaid packages) instead of the source workspace's own `node_modules`.
 */
function copyPackageWithoutNodeModules(source: string, dest: string): void {
  const realSource = realpathSync(source);
  removePath(dest);
  ensureDir(dirname(dest));
  cpSync(realSource, dest, {
    recursive: true,
    filter: (src) => basename(src) !== "node_modules",
  });
}

function hasLowIntegrityLabel(targetPath: string): boolean {
  if (process.platform !== "win32" || !existsSync(targetPath)) return false;
  try {
    const acl = execFileSync("icacls", [targetPath], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return /Mandatory Label\\Low Mandatory Level/i.test(acl);
  } catch {
    return false;
  }
}

function findCachedFile(dir: string, filename: string): string | undefined {
  if (!existsSync(dir)) return undefined;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findCachedFile(fullPath, filename);
      if (found !== undefined) return found;
    } else if (entry.name === filename) {
      return fullPath;
    }
  }
  return undefined;
}

function provisionLocalElectronFromCache(
  frontendDesktopElectron: string,
  harnessElectronPkgDir: string,
): boolean {
  const pkg = readJSON<{ version: string }>(join(harnessElectronPkgDir, "package.json"));
  const zipName = `electron-v${pkg.version}-win32-${process.arch}.zip`;
  const checksumsPath = join(harnessElectronPkgDir, "checksums.json");
  if (!existsSync(checksumsPath)) return false;
  const checksums = readJSON<Record<string, string>>(checksumsPath);
  const expectedSha256 = checksums[zipName];
  if (!expectedSha256) return false;

  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) return false;
  const zipPath = findCachedFile(join(localAppData, "electron", "Cache"), zipName);
  if (!zipPath) return false;

  const actualSha256 = createHash("sha256").update(readFileSync(zipPath)).digest("hex");
  if (actualSha256.toLowerCase() !== expectedSha256.toLowerCase()) {
    throw new Error(`dev-desktop: SHA-256 mismatch for cached ${zipName}`);
  }

  const distDir = dirname(frontendDesktopElectron);
  removePath(distDir);
  mkdirSync(distDir, { recursive: true });
  execFileSync(
    "powershell",
    [
      "-NoProfile",
      "-Command",
      `Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory('${zipPath.replaceAll("'", "''")}', '${distDir.replaceAll("'", "''")}')`,
    ],
    { stdio: "inherit" },
  );
  process.stdout.write(`dev-desktop: provisioned clean Electron ${pkg.version} at ${distDir}\n`);
  return existsSync(frontendDesktopElectron) && !hasLowIntegrityLabel(frontendDesktopElectron);
}

function resolveDesktopElectronExe(
  frontendDesktopElectron: string,
  harnessElectronExe: string,
  harnessElectronPkgDir: string,
): string {
  if (process.platform !== "win32") {
    return existsSync(frontendDesktopElectron) ? frontendDesktopElectron : harnessElectronExe;
  }
  if (existsSync(frontendDesktopElectron) && !hasLowIntegrityLabel(frontendDesktopElectron)) {
    return frontendDesktopElectron;
  }
  if (!hasLowIntegrityLabel(harnessElectronExe)) {
    return harnessElectronExe;
  }
  if (provisionLocalElectronFromCache(frontendDesktopElectron, harnessElectronPkgDir)) {
    return frontendDesktopElectron;
  }
  throw new Error(
    `dev-desktop: ${harnessElectronExe} has Windows Low Mandatory Level (NW) and no clean cached Electron zip was found. Run \`icacls "${dirname(harnessElectronExe)}" /setintegritylevel (OI)(CI)M\` or reinstall Electron in a Medium-integrity directory.`,
  );
}

/**
 * Split a YAML sequence document into top-level item blocks (each starting with `- ` at column 0).
 */
function splitTopLevelYamlItems(content: string): string[] {
  const lines = content.replaceAll("\r\n", "\n").split("\n");
  const items: string[] = [];
  let current: string[] | undefined;
  for (const line of lines) {
    if (line.startsWith("- ")) {
      if (current !== undefined) items.push(current.join("\n").trimEnd());
      current = [line];
    } else if (current !== undefined) {
      current.push(line);
    }
  }
  if (current !== undefined) items.push(current.join("\n").trimEnd());
  return items;
}

/**
 * Return true when a top-level patch item is managed by dev-desktop (either a pure
 * `{ id, disabled: true }` row or an `insert` block whose rows are all managed Vue/session IDs).
 */
function isManagedDesktopPatchItem(
  block: string,
  managedDisabledIds: ReadonlySet<string>,
  managedInsertIds: ReadonlySet<string>,
): boolean {
  const trimmed = block.trim();
  const disableMatch = /^- id:\s*['"]?([^\s'"]+)['"]?\s*\n\s+disabled:\s*true\s*$/u.exec(trimmed);
  if (disableMatch !== null) {
    return managedDisabledIds.has(disableMatch[1]);
  }
  if (/^- insert:\s*$/mu.test(trimmed.split("\n")[0] ?? "")) {
    const nestedIds = [...trimmed.matchAll(/^\s{2,}-\s+id:\s*['"]?([^\s'"]+)['"]?\s*$/gmu)].map(
      (match) => match[1],
    );
    return nestedIds.length > 0 && nestedIds.every((id) => managedInsertIds.has(id));
  }
  return false;
}

export function mergeDesktopProfilePatch(managedContent: string, existingContent: string): string {
  const managedTrimmed = managedContent.trimEnd();
  const managedDisabledIds = new Set<string>();
  const managedInsertIds = new Set<string>();
  for (const block of splitTopLevelYamlItems(managedTrimmed)) {
    const disableMatch = /^- id:\s*['"]?([^\s'"]+)['"]?\s*\n\s+disabled:\s*true\s*$/u.exec(
      block.trim(),
    );
    if (disableMatch !== null) {
      managedDisabledIds.add(disableMatch[1]);
      continue;
    }
    if (/^- insert:\s*$/mu.test(block.trim().split("\n")[0] ?? "")) {
      for (const match of block.matchAll(/^\s{2,}-\s+id:\s*['"]?([^\s'"]+)['"]?\s*$/gmu)) {
        managedInsertIds.add(match[1]);
      }
    }
  }
  const preservedUserBlocks = splitTopLevelYamlItems(existingContent).filter(
    (block) => !isManagedDesktopPatchItem(block, managedDisabledIds, managedInsertIds),
  );
  return preservedUserBlocks.length > 0
    ? `${managedTrimmed}\n${preservedUserBlocks.join("\n")}\n`
    : `${managedTrimmed}\n`;
}

async function prepareDesktopAppDir(
  desktopPkg: { version: string; dependencies?: Record<string, string> },
  harnessRequire: NodeJS.Require,
): Promise<void> {
  removePath(DESKTOP_APP_DIR);
  mkdirSync(DESKTOP_APP_DIR, { recursive: true, mode: 0o700 });
  cpSync(join(FRONTEND_DESKTOP, "package.json"), join(DESKTOP_APP_DIR, "package.json"));
  cpSync(join(HARNESS_DESKTOP, "lib"), join(DESKTOP_APP_DIR, "lib"), { recursive: true });
  cpSync(join(FRONTEND_DESKTOP, "resources"), join(DESKTOP_APP_DIR, "resources"), {
    recursive: true,
  });
  cpSync(join(FRONTEND_DESKTOP, "renderer"), join(DESKTOP_APP_DIR, "renderer"), {
    recursive: true,
  });
  linkDir(join(HARNESS_DESKTOP, "node_modules"), join(DESKTOP_APP_DIR, "node_modules"));

  const tsdownEntry = pathToFileURL(harnessRequire.resolve("tsdown")).href;
  const { build: tsdownBuild } = (await import(tsdownEntry)) as {
    build: (config: Record<string, unknown>) => Promise<unknown>;
  };
  const { packagedImportsPlugin } = await import(
    pathToFileURL(join(FRONTEND_DESKTOP, "scripts/desktop-bundle-imports.mjs")).href
  );
  const mainProcessImports = {
    packages: new Set(["electron", ...Object.keys(desktopPkg.dependencies ?? {})]),
    nodeBuiltins: true,
  };
  const harnessDesktopRequire = createRequire(join(HARNESS_DESKTOP, "package.json"));
  const harnessFallbackResolve = {
    name: "dsh-frontend-desktop-harness-resolve",
    resolveId(id: string) {
      if (
        id.startsWith(".") ||
        id.startsWith("/") ||
        id.startsWith("node:") ||
        isBuiltin(id) ||
        /^[a-zA-Z]:/.test(id)
      ) {
        return null;
      }
      if (mainProcessImports.packages.has(id)) {
        return null;
      }
      for (const pkg of mainProcessImports.packages) {
        if (id.startsWith(`${pkg}/`)) return null;
      }
      try {
        return harnessDesktopRequire.resolve(id);
      } catch {
        return null;
      }
    },
  };
  await tsdownBuild({
    config: false,
    cwd: HARNESS_DESKTOP,
    entry: [join(FRONTEND_DESKTOP, "src/main.ts")],
    outDir: join(DESKTOP_APP_DIR, "lib"),
    format: ["esm"],
    platform: "node",
    target: "es2024",
    fixedExtension: false,
    dts: false,
    clean: false,
    define: { "process.env.DSH_CLIENT_VERSION": JSON.stringify(desktopPkg.version) },
    deps: { neverBundle: ["electron"] },
    plugins: [harnessFallbackResolve, packagedImportsPlugin(mainProcessImports)],
  });
}

export async function runDevDesktop(
  rawArgs: readonly string[] = process.argv.slice(2),
): Promise<void> {
  loadFrontendEnv(FRONTEND_ROOT, "desktop");
  const args = new Set(rawArgs);
  const skipBuild = args.has("--skip-build");
  const prepareOnly = args.has("--prepare-only");
  const headlessSmoke = args.has("--headless-smoke");

  if (!existsSync(join(HARNESS_DESKTOP, "package.json"))) {
    throw new Error(`dev-desktop: missing deepseek-harness desktop app at ${HARNESS_DESKTOP}`);
  }

  const { importedCommit } = readJSON<{ importedCommit: string }>(
    join(FRONTEND_ROOT, "upstream-lock.json"),
  );
  if (execGit(HARNESS_ROOT, ["rev-parse", "HEAD"]) !== importedCommit) {
    throw new Error(
      "dev-desktop: checkout differs from importedCommit; review local changes and run `vp run desktop:sync-harness` first.",
    );
  }

  if (!skipBuild) {
    await execa("vp", ["run", "build"], {
      cwd: FRONTEND_ROOT,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
  }

  const workspaceLinkReady = existsSync(
    join(
      HARNESS_ROOT,
      "packages/skill/tool-workspace-dependencies/node_modules/@deepseek-ai/dsh-error/lib/index.js",
    ),
  );
  if (!workspaceLinkReady) {
    process.stdout.write(
      "dev-desktop: deepseek-harness workspace dependencies are out of sync, running `pnpm install --frozen-lockfile --ignore-scripts`...\n",
    );
    await execa("pnpm", ["install", "--frozen-lockfile", "--ignore-scripts"], {
      cwd: HARNESS_ROOT,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
  }

  let desktopPkg = readJSON<{ version: string }>(join(HARNESS_DESKTOP, "package.json"));
  const frontendDshPkg = readJSON<{ version: string }>(join(FRONTEND_DSH, "package.json"));
  const harnessArtifactsReady =
    existsSync(join(HARNESS_DESKTOP, "lib/main.js")) &&
    existsSync(join(HARNESS_HOST, "lib/index.js")) &&
    existsSync(join(HARNESS_ROOT, "packages/util/error/lib/index.js"));
  if (!harnessArtifactsReady || desktopPkg.version !== frontendDshPkg.version) {
    process.stdout.write(
      "dev-desktop: deepseek-harness host/desktop artifacts need sync, running `vp run desktop:sync-harness`...\n",
    );
    await execa("vp", ["run", "desktop:sync-harness"], {
      cwd: FRONTEND_ROOT,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    desktopPkg = readJSON<{ version: string }>(join(HARNESS_DESKTOP, "package.json"));
    if (desktopPkg.version !== frontendDshPkg.version) {
      throw new Error(
        `dev-desktop: deepseek-harness desktop (${desktopPkg.version}) != frontend @deepseek-ai/dsh (${frontendDshPkg.version}) even after desktop:sync-harness.`,
      );
    }
  }
  const harnessRequire = createRequire(join(HARNESS_DESKTOP, "package.json"));
  const frontendDesktopElectron = join(
    FRONTEND_ROOT,
    "apps/desktop/node_modules/electron/dist/electron.exe",
  );
  const harnessElectronExe = harnessRequire("electron") as string;
  const harnessElectronPkgDir = dirname(harnessRequire.resolve("electron/package.json"));
  const electronExe = resolveDesktopElectronExe(
    frontendDesktopElectron,
    harnessElectronExe,
    harnessElectronPkgDir,
  );
  const pnpmPkg = readJSON<{ version: string }>(
    join(HARNESS_DESKTOP, "node_modules/pnpm/package.json"),
  );
  const cleanEnv = { ...process.env };
  delete cleanEnv.NODE_OPTIONS;
  let nodeVersion = process.versions.node;
  try {
    nodeVersion =
      execFileSync(electronExe, ["-p", "process.versions.node"], {
        encoding: "utf8",
        env: { ...cleanEnv, ELECTRON_RUN_AS_NODE: "1" },
      }).trim() || process.versions.node;
  } catch {
    // Fallback to host Node version when Electron cannot run in restricted/headless environments.
  }

  const { DESKTOP_HOST_PROTOCOL_VERSION } = await import(
    pathToFileURL(join(HARNESS_DESKTOP, "src/host-protocol.ts")).href
  );
  const { DESKTOP_HOST_PACKAGE } = await import(
    pathToFileURL(join(HARNESS_DESKTOP, "src/core-package-set.ts")).href
  );
  const { PROFILE_TEMPLATES } = harnessRequire("@deepseek-ai/dsh-official-bundles") as {
    PROFILE_TEMPLATES: { web: { bundles: readonly string[] } };
  };
  const { DESKTOP_RUNTIME_FILE } = await import(
    pathToFileURL(join(HARNESS_DESKTOP, "src/runtime-tree.ts")).href
  );
  const { desktopTargetPlatform, developmentRuntimeDirectory, resolveDesktopBuildTarget } =
    await import(pathToFileURL(join(HARNESS_DESKTOP, "scripts/desktop-build-paths.mjs")).href);
  const { preparePrimaryRuntime } = await import(
    pathToFileURL(join(HARNESS_DESKTOP, "scripts/prepare-primary-runtime.ts")).href
  );

  const release = {
    schemaVersion: 1,
    version: desktopPkg.version,
    hostProtocolVersion: DESKTOP_HOST_PROTOCOL_VERSION,
    nodeVersion,
    pnpmVersion: pnpmPkg.version,
  };

  removePath(PROJECT_DIR);
  mkdirSync(PROJECT_DIR, { recursive: true, mode: 0o700 });
  writeFileSync(
    join(PROJECT_DIR, "package.json"),
    `${JSON.stringify(
      {
        name: "@deepseek-ai/dsh-desktop-runtime",
        private: true,
        version: "0.0.0",
        dependencies: {
          "@deepseek-ai/dsh": release.version,
          [DESKTOP_HOST_PACKAGE]: release.version,
        },
        dsh: {
          profile: {
            bundles: [...PROFILE_TEMPLATES.web.bundles, DESKTOP_HOST_PACKAGE],
          },
        },
      },
      undefined,
      2,
    )}\n`,
    { mode: 0o600 },
  );
  writeFileSync(
    join(PROJECT_DIR, "pnpm-workspace.yaml"),
    "packages:\n  - .\n\nnodeLinker: hoisted\nautoInstallPeers: false\n",
    { mode: 0o600 },
  );
  const destModules = join(PROJECT_DIR, "node_modules");
  mkdirSync(destModules, { recursive: true });

  // 1. Base dependencies from deepseek-harness (includes desktop-host and S1/C1/C2)
  const names = new Set<string>(
    mirrorDeps(join(HARNESS_ROOT, "node_modules/.pnpm/node_modules"), destModules),
  );
  copyPackageWithoutNodeModules(HARNESS_HOST, join(destModules, "@deepseek-ai/dsh-desktop-host"));
  names.add("@deepseek-ai/dsh-desktop-host");
  for (const harnessOnlyPkg of [
    "@deepseek-ai/dsh-host-authentication-desktop",
    "@deepseek-ai/dsh-remote-config",
  ]) {
    const destPkg = join(destModules, harnessOnlyPkg);
    if (existsSync(destPkg)) {
      copyPackageWithoutNodeModules(destPkg, destPkg);
    }
  }

  // 2. Overlay frontend's S2 hybrid tarballs + dsh + dsh-web-app (resolves Vue overrides)
  const frontendWebAppEntry = readdirSync(join(FRONTEND_ROOT, "node_modules/.pnpm"), {
    withFileTypes: true,
  }).find((entry) => entry.isDirectory() && entry.name.startsWith("@deepseek-ai+dsh-web-app@"));
  if (frontendWebAppEntry !== undefined) {
    const webAppScoped = join(
      FRONTEND_ROOT,
      "node_modules/.pnpm",
      frontendWebAppEntry.name,
      "node_modules/@deepseek-ai",
    );
    if (existsSync(webAppScoped)) {
      for (const scoped of readdirSync(webAppScoped, { withFileTypes: true })) {
        if (!scoped.isDirectory() && !scoped.isSymbolicLink()) continue;
        const pkgName = `@deepseek-ai/${scoped.name}`;
        linkDir(join(webAppScoped, scoped.name), join(destModules, "@deepseek-ai", scoped.name));
        names.add(pkgName);
      }
    }
  }
  for (const name of mirrorDeps(
    join(FRONTEND_ROOT, "node_modules/.pnpm/node_modules"),
    destModules,
  )) {
    if (name.startsWith("@deepseek-ai/")) names.add(name);
  }
  linkDir(FRONTEND_DSH, join(destModules, "@deepseek-ai/dsh"));
  names.add("@deepseek-ai/dsh");

  // 3. Overlay frontend's S3 Vue workspace packages (apps/web + dsh-packages)
  for (const [pkgName, pkgDir] of Object.entries(discoverS3WorkspacePackages())) {
    linkDir(pkgDir, join(destModules, ...pkgName.split("/")));
    names.add(pkgName);
  }

  const sessionStatusPkgDir = join(
    FRONTEND_ROOT,
    "node_modules/@deepseek-ai/dsh-client-ui-session-status",
  );
  if (existsSync(sessionStatusPkgDir)) {
    linkDir(sessionStatusPkgDir, join(destModules, "@deepseek-ai/dsh-client-ui-session-status"));
    names.add("@deepseek-ai/dsh-client-ui-session-status");
  }

  const sharedPackages = [...names].toSorted().flatMap((name) => {
    const manifestPath = join(destModules, name, "package.json");
    if (!existsSync(manifestPath)) return [];
    const manifest = readJSON<{ version?: string }>(manifestPath);
    return typeof manifest.version === "string"
      ? [{ name, version: manifest.version, path: `node_modules/${name}` }]
      : [];
  });

  const target = resolveDesktopBuildTarget();
  const runtimeDescriptor = {
    schemaVersion: 1,
    release,
    ...desktopTargetPlatform(target),
    sharedPackages,
    files: [],
  };
  writeFileSync(
    join(PROJECT_DIR, DESKTOP_RUNTIME_FILE),
    `${JSON.stringify(runtimeDescriptor, undefined, 2)}\n`,
  );

  await preparePrimaryRuntime({ deferSmoke: true });

  await prepareDesktopAppDir(
    readJSON<{ version: string; dependencies?: Record<string, string> }>(
      join(FRONTEND_DESKTOP, "package.json"),
    ),
    harnessRequire,
  );

  const home = resolve(process.env.DSH_HOME ?? join(DEV_BUILD_ROOT, "home"));
  const desktopProfilePatch = join(home, "profiles/desktop/cordis.patch.yml");
  const vuePatchPath = join(FRONTEND_ROOT, "dsh-packages/bundle/web-app/vue-client.patch.yml");
  const dshPackagesRoot = join(FRONTEND_ROOT, "dsh-packages").replaceAll("\\", "/");
  const rowOverrides = readFileSync(vuePatchPath, "utf8")
    .trimEnd()
    .replaceAll('name: "../../', `name: "${dshPackagesRoot}/`);
  const sessionInsert = existsSync(sessionStatusPkgDir)
    ? `- insert:\n    - id: ui-session-status\n      name: '${realpathSync(join(sessionStatusPkgDir, "lib/index.js")).replaceAll("\\", "/")}'\n`
    : "";
  const managedPatch = `${rowOverrides}\n${sessionInsert}`;
  const existingPatch = existsSync(desktopProfilePatch)
    ? readFileSync(desktopProfilePatch, "utf8")
    : "";
  const nextPatch = mergeDesktopProfilePatch(managedPatch, existingPatch);
  if (existingPatch !== nextPatch) {
    ensureDir(dirname(desktopProfilePatch));
    writeFileSync(desktopProfilePatch, nextPatch, "utf8");
  }
  const userData = resolve(
    process.env.DSH_DESKTOP_USER_DATA_DIR ?? join(DEV_BUILD_ROOT, "electron-user-data"),
  );
  const mainPort = process.env.DSH_DESKTOP_MAIN_INSPECT_PORT ?? "9229";
  const rendererPort = process.env.DSH_DESKTOP_RENDERER_DEBUG_PORT ?? "9222";
  const hostPort = process.env.DSH_DESKTOP_HOST_INSPECT_PORT ?? "9230";

  process.stdout.write(`dev-desktop: DSH_DESKTOP_DSH_DIR=${PROJECT_DIR}\n`);
  process.stdout.write(`dev-desktop: DSH_HOME=${home}\n`);
  process.stdout.write(`dev-desktop: userData=${userData}\n`);

  if (prepareOnly) {
    process.stdout.write("dev-desktop: prepare-only complete\n");
    return;
  }

  const env: NodeJS.ProcessEnv = {
    ...cleanEnv,
    DSH_HOME: home,
    DSH_DESKTOP_DSH_DIR: PROJECT_DIR,
    DSH_DESKTOP_PRIMARY_RUNTIME_DIR:
      process.env.DSH_DESKTOP_PRIMARY_RUNTIME_DIR ?? developmentRuntimeDirectory(),
    DSH_DESKTOP_HOST_INSPECT_PORT: hostPort,
    DSH_DESKTOP_OPEN_DEVTOOLS: headlessSmoke ? "0" : (process.env.DSH_DESKTOP_OPEN_DEVTOOLS ?? "1"),
    ELECTRON_ENABLE_LOGGING: process.env.ELECTRON_ENABLE_LOGGING ?? "1",
  };

  mkdirSync(userData, { recursive: true });

  const extraElectronArgs = (process.env.DSH_DESKTOP_ELECTRON_ARGS ?? "")
    .split(/\s+/)
    .map((arg) => arg.trim())
    .filter((arg) => arg.length > 0);

  const electronArgs = [
    `--inspect=127.0.0.1:${mainPort}`,
    `--remote-debugging-port=${rendererPort}`,
    `--user-data-dir=${userData}`,
    ...extraElectronArgs,
    DESKTOP_APP_DIR,
  ];

  await new Promise<void>((resolvePromise, reject) => {
    const child = spawn(electronExe, electronArgs, {
      cwd: HARNESS_DESKTOP,
      env,
      stdio: ["inherit", "pipe", "pipe"],
    });
    child.stdout?.pipe(process.stdout);
    child.stderr?.pipe(process.stderr);
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolvePromise();
      else reject(new Error(`dev-desktop: electron exited with ${String(code ?? signal)}`));
    });
  });
}
