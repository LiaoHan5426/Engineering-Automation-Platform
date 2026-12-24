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
