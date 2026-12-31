import { createRegistry, type AppManifest, type AppRegistry } from "@eap/access";

export function createPortalRegistry(): AppRegistry {
  const websiteUrl =
    import.meta.env.VITE_WEBSITE_REMOTE_URL || "http://127.0.0.1:5184/remoteEntry.js";
  const adminUrl = import.meta.env.VITE_ADMIN_REMOTE_URL || "http://127.0.0.1:5182/remoteEntry.js";
  const consoleUrl =
    import.meta.env.VITE_CONSOLE_REMOTE_URL || "http://127.0.0.1:5181/remoteEntry.js";
  const workspaceUrl =
    import.meta.env.VITE_WORKSPACE_REMOTE_URL || "http://127.0.0.1:5183/remoteEntry.js";
  const workbenchUrl = import.meta.env.VITE_WORKBENCH_URL || "http://127.0.0.1:5173/";

  const manifests: AppManifest[] = [
    {
      id: "website",
      title: "产品门户",
      source: "module",
      mount: {
        kind: "remote-mf",
        remoteName: "eap_website",
        entry: websiteUrl,
        exposedModule: "./entry",
        version: "0.1.0",
      },
    },
    {
      id: "workspace",
      permission: "workspace",
      title: "使用入口",
      source: "module",
      mount: {
        kind: "remote-mf",
        remoteName: "eap_workspace",
        entry: workspaceUrl,
        exposedModule: "./entry",
        version: "0.1.0",
      },
    },
    {
      id: "console",
      permission: "console",
      title: "业务控制台",
      source: "module",
      mount: {
        kind: "remote-mf",
        remoteName: "eap_console",
        entry: consoleUrl,
        exposedModule: "./entry",
        version: "0.1.0",
      },
    },
    {
      id: "admin",
      permission: "admin",
      title: "平台管理",
      source: "module",
      mount: {
        kind: "remote-mf",
        remoteName: "eap_admin",
        entry: adminUrl,
        exposedModule: "./entry",
        version: "0.1.0",
      },
    },
    {
      id: "workbench",
      permission: "workbench",
      title: "DSH 工作台",
      source: "dsh",
      mount: {
        kind: "iframe",
        entry: workbenchUrl,
        singleton: true,
        keepAlive: true,
        bridge: false,
        allow: "clipboard-read; clipboard-write; microphone",
      },
    },
  ];

  return createRegistry(manifests);
}

export const registry = createPortalRegistry();

export interface ModuleVersion {
  id: string;
  entry: string;
  version: string;
}

export function createModuleManager(
  apps: AppRegistry,
  readManifest: () => Promise<readonly ModuleVersion[]>,
  reload: (id: string) => Promise<void>,
  base = window.location.origin,
) {
  const origins = new Map<string, string>();
  for (const { id, mount } of apps.list()) {
    if (mount.kind === "remote-mf") origins.set(id, new URL(mount.entry, base).origin);
  }
  const pending = new Set<string>();
  function validate({ id, entry, version }: ModuleVersion) {
    const url = new URL(entry, base);
    if (
      !entry.trim() ||
      !version.trim() ||
      entry.includes("#") ||
      url.username ||
      url.password ||
      !["http:", "https:"].includes(url.protocol) ||
      !origins.has(id) ||
      (url.origin !== origins.get(id) && url.origin !== new URL(base).origin)
    ) {
      throw new Error(`Invalid module entry for ${id}`);
    }
  }
  return {
    async initialize() {
      const modules = (await readManifest()).filter(({ id }) => origins.has(id));
      modules.forEach(validate);
      for (const mod of modules) apps.updateRemoteEntry?.(mod.id, mod);
    },
    async activate({ id, entry, version }: ModuleVersion) {
      const previous = apps.get(id)?.mount;
      if (previous?.kind !== "remote-mf" || !apps.updateRemoteEntry || pending.has(id)) {
        throw new Error(`Module unavailable or updating: ${id}`);
      }
      pending.add(id);
      try {
        // A DOM notification is not authority to execute a new remote.
        const approved = (await readManifest()).find((mod) => mod.id === id);
        if (!approved || approved.entry !== entry || approved.version !== version) {
          throw new Error(`Module version not confirmed: ${id}`);
        }
        validate(approved);
        apps.updateRemoteEntry(id, approved);
        try {
          await reload(id);
        } catch (error) {
          apps.updateRemoteEntry(id, previous);
          throw error;
        }
      } finally {
        pending.delete(id);
      }
    },
  };
}
