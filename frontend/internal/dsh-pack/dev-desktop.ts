/**
 * Launch the Electron desktop shell (`deepseek-harness/apps/desktop`) loaded with
 * `frontend/`'s Vue web build (`apps/web/dist`), S3 Vue packages (`dsh-packages/`),
 * and S2 hybrid tarballs (`build-overrides/tarballs/`).
 *
 * Usage:
 *   pnpm --dir frontend run dev:desktop [-- --skip-build] [-- --prepare-only] [-- --headless-smoke]
 */
import { execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execa } from "execa";
import { loadFrontendEnv } from "./env.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = resolve(HERE, "../..");
const REPO_ROOT = resolve(FRONTEND_ROOT, "..");
const HARNESS_ROOT = resolve(REPO_ROOT, "deepseek-harness");
const HARNESS_DESKTOP = join(HARNESS_ROOT, "apps/desktop");
const HARNESS_HOST = join(HARNESS_ROOT, "apps/desktop-host");
const FRONTEND_DSH = join(FRONTEND_ROOT, "node_modules/@deepseek-ai/dsh");
const DEV_BUILD_ROOT = join(FRONTEND_ROOT, "apps/desktop/.desktop-build/development-vue");
const PROJECT_DIR = join(DEV_BUILD_ROOT, "project");

const S3_WORKSPACE_PACKAGES: Record<string, string> = {
  "@deepseek-ai/dsh-web-frontend": join(FRONTEND_ROOT, "apps/web"),
  "@deepseek-ai/dsh-client-ui-primitives": join(FRONTEND_ROOT, "dsh-packages/vue-ui/primitives"),
  "@deepseek-ai/dsh-client-ui-renderer": join(FRONTEND_ROOT, "dsh-packages/client/ui-renderer-vue"),
  "@deepseek-ai/dsh-client-ui-slots": join(FRONTEND_ROOT, "dsh-packages/client/ui-slots"),
  "@deepseek-ai/dsh-client-web": join(FRONTEND_ROOT, "dsh-packages/client/web"),
};

function readJson<T = Record<string, unknown>>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
}

function removePath(target: string): void {
  try {
    const stat = lstatSync(target);
    if (stat.isSymbolicLink()) unlinkSync(target);
    else rmSync(target, { recursive: true, force: true });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
}

function linkDir(source: string, dest: string): void {
  removePath(dest);
  mkdirSync(dirname(dest), { recursive: true });
  symlinkSync(realpathSync(source), dest, process.platform === "win32" ? "junction" : "dir");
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

async function main(): Promise<void> {
  loadFrontendEnv(FRONTEND_ROOT, "desktop");
  const args = new Set(process.argv.slice(2));
  const skipBuild = args.has("--skip-build");
  const prepareOnly = args.has("--prepare-only");
  const headlessSmoke = args.has("--headless-smoke");

  if (!existsSync(join(HARNESS_DESKTOP, "package.json"))) {
    throw new Error(`dev-desktop: missing deepseek-harness desktop app at ${HARNESS_DESKTOP}`);
  }

  if (!skipBuild) {
    await execa("vp", ["run", "build"], {
      cwd: FRONTEND_ROOT,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
  }

  if (
    !existsSync(join(HARNESS_DESKTOP, "lib/main.js")) ||
    !existsSync(join(HARNESS_HOST, "lib/index.js"))
  ) {
    await execa(
      "pnpm",
      [
        "--dir",
        HARNESS_ROOT,
        "--filter",
        "@deepseek-ai/dsh-desktop",
        "--filter",
        "@deepseek-ai/dsh-desktop-host",
        "build",
      ],
      {
        cwd: REPO_ROOT,
        stdio: "inherit",
        shell: process.platform === "win32",
      },
    );
  }

  const desktopPkg = readJson<{ version: string }>(join(HARNESS_DESKTOP, "package.json"));
  const frontendDshPkg = readJson<{ version: string }>(join(FRONTEND_DSH, "package.json"));
  if (desktopPkg.version !== frontendDshPkg.version) {
    throw new Error(
      `dev-desktop: deepseek-harness desktop (${desktopPkg.version}) != frontend @deepseek-ai/dsh (${frontendDshPkg.version}). Run \`vp run desktop:sync-harness\` first.`,
    );
  }
  const harnessRequire = createRequire(join(HARNESS_DESKTOP, "package.json"));
  const frontendDesktopElectron = join(
    FRONTEND_ROOT,
    "apps/desktop/node_modules/electron/dist/electron.exe",
  );
  const electronExe = existsSync(frontendDesktopElectron)
    ? frontendDesktopElectron
    : (harnessRequire("electron") as string);
  const pnpmPkg = readJson<{ version: string }>(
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
  const { createDevelopmentProjectMetadata } = await import(
    pathToFileURL(join(HARNESS_DESKTOP, "src/project-manager.ts")).href
  );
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
  createDevelopmentProjectMetadata(PROJECT_DIR, release);
  const destModules = join(PROJECT_DIR, "node_modules");
  mkdirSync(destModules, { recursive: true });

  // 1. Base dependencies from deepseek-harness (includes desktop-host and S1/C1/C2)
  const names = new Set<string>(
    mirrorDeps(join(HARNESS_ROOT, "node_modules/.pnpm/node_modules"), destModules),
  );
  linkDir(HARNESS_HOST, join(destModules, "@deepseek-ai/dsh-desktop-host"));
  names.add("@deepseek-ai/dsh-desktop-host");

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
  for (const [pkgName, pkgDir] of Object.entries(S3_WORKSPACE_PACKAGES)) {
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
    const manifest = readJson<{ version?: string }>(manifestPath);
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

  const home = resolve(process.env.DSH_HOME ?? join(DEV_BUILD_ROOT, "home"));
  const desktopProfilePatch = join(home, "profiles/desktop/cordis.patch.yml");
  if (!existsSync(desktopProfilePatch) && existsSync(sessionStatusPkgDir)) {
    const sessionStatusEntry = realpathSync(join(sessionStatusPkgDir, "lib/index.js")).replaceAll(
      "\\",
      "/",
    );
    mkdirSync(dirname(desktopProfilePatch), { recursive: true });
    writeFileSync(
      desktopProfilePatch,
      `- insert:\n    - id: ui-session-status\n      name: '${sessionStatusEntry}'\n`,
      "utf8",
    );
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

  const electronArgs = [
    `--inspect=127.0.0.1:${mainPort}`,
    `--remote-debugging-port=${rendererPort}`,
    `--user-data-dir=${userData}`,
    HARNESS_DESKTOP,
  ];

  await new Promise<void>((resolvePromise, reject) => {
    const child = spawn(electronExe, electronArgs, { cwd: HARNESS_DESKTOP, env, stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolvePromise();
      else reject(new Error(`dev-desktop: electron exited with ${String(code ?? signal)}`));
    });
  });
}

await main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
