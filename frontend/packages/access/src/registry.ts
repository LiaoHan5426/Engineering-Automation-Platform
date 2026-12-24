import type { AppManifest } from "./types.ts";

const APP_ID_PATTERN = /^[a-z][a-z0-9-]*$/;
const REMOTE_NAME_PATTERN = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/;

export interface AppRegistry {
  get(appId: string): AppManifest | undefined;
  list(): readonly AppManifest[];
  updateRemoteEntry?(appId: string, patch: { entry: string; version?: string }): AppManifest;
}

export function assertAppId(appId: string): void {
  if (!APP_ID_PATTERN.test(appId)) {
    throw new Error(`app id must match ${APP_ID_PATTERN.source}, received "${appId}"`);
  }
}

export function isAppId(value: string): boolean {
  return APP_ID_PATTERN.test(value);
}

function assertNonEmptyEntry(appId: string, kind: "iframe" | "remote-mf", entry: string): void {
  if (entry === "" || entry.includes("#")) {
    throw new Error(`app "${appId}" needs a non-empty ${kind} entry without "#"`);
  }
}

function validateManifest(app: AppManifest): void {
  assertAppId(app.id);
  if (app.source === "dsh" && (app.mount.kind !== "iframe" || app.mount.singleton !== true)) {
    throw new Error(`DSH app "${app.id}" must be a singleton iframe`);
  }

  if (app.mount.kind === "remote-mf") {
    if (!REMOTE_NAME_PATTERN.test(app.mount.remoteName)) {
      throw new Error(
        `app "${app.id}" remoteName must match ${REMOTE_NAME_PATTERN.source}, received "${app.mount.remoteName}"`,
      );
    }
    assertNonEmptyEntry(app.id, "remote-mf", app.mount.entry);
    if (!app.mount.exposedModule.startsWith("./")) {
      throw new Error(
        `app "${app.id}" exposedModule must start with "./", received "${app.mount.exposedModule}"`,
      );
    }
    return;
  }

  if (app.mount.kind === "iframe") {
    assertNonEmptyEntry(app.id, "iframe", app.mount.entry);
    return;
  }

  if (app.mount.href === "") {
    throw new Error(`app "${app.id}" needs a non-empty link href`);
  }
}

/** Validate manifests once at shell start-up and index them by id. */
export function createRegistry(manifests: readonly AppManifest[]): AppRegistry {
  const byId = new Map<string, AppManifest>();
  for (const app of manifests) {
    validateManifest(app);
    if (byId.has(app.id)) throw new Error(`duplicate app id "${app.id}"`);
    byId.set(app.id, app);
  }
  return {
    get: (appId) => byId.get(appId),
    list: () => [...byId.values()],
    updateRemoteEntry(appId, patch) {
      const existing = byId.get(appId);
      if (!existing || existing.mount.kind !== "remote-mf") {
        throw new Error(`app "${appId}" is not a remote-mf module`);
      }
      const next: AppManifest = {
        ...existing,
        mount: {
          ...existing.mount,
          entry: patch.entry,
          ...(patch.version !== undefined ? { version: patch.version } : {}),
        },
      };
      validateManifest(next);
      byId.set(appId, next);
      return next;
    },
  };
}
