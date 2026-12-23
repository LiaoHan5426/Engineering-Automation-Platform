import { createRegistry, type AppManifest, type AppRegistry } from "@eap/access";

export function createPortalRegistry(): AppRegistry {
  const consoleEntryUrl =
    import.meta.env.VITE_CONSOLE_REMOTE_URL || "http://127.0.0.1:5181/remoteEntry.js";

  const manifests: AppManifest[] = [
    {
      id: "console",
      title: "控制台",
      source: "module",
      mount: {
        kind: "remote-mf",
        remoteName: "eap_console",
        entry: consoleEntryUrl,
        exposedModule: "./entry",
      },
    },
  ];

  return createRegistry(manifests);
}
