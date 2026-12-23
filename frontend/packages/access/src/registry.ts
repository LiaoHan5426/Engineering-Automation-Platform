import type { AppManifest } from "./types.ts";

const APP_ID_PATTERN = /^[a-z][a-z0-9-]*$/;

export interface AppRegistry {
  get(appId: string): AppManifest | undefined;
  list(): readonly AppManifest[];
}

export function assertAppId(appId: string): void {
  if (!APP_ID_PATTERN.test(appId)) {
    throw new Error(`app id must match ${APP_ID_PATTERN.source}, received "${appId}"`);
  }
}

export function isAppId(value: string): boolean {
  return APP_ID_PATTERN.test(value);
}

function validateManifest(app: AppManifest): void {
  assertAppId(app.id);
  if (app.mount.kind === "iframe") {
    if (app.mount.entry === "" || app.mount.entry.includes("#")) {
      throw new Error(`app "${app.id}" needs a non-empty iframe entry without "#"`);
    }
    if (app.source === "dsh" && app.mount.singleton !== true) {
      throw new Error(`DSH app "${app.id}" must be a singleton iframe`);
    }
  } else {
    if (app.mount.href === "") throw new Error(`app "${app.id}" needs a non-empty link href`);
    if (app.source === "dsh") throw new Error(`DSH app "${app.id}" must be a singleton iframe`);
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
  const list = [...byId.values()];
  return {
    get: (appId) => byId.get(appId),
    list: () => list,
  };
}
