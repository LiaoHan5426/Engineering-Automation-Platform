import { defineModuleConfig } from "@eap/vite-config";

export default defineModuleConfig(async () => ({
  federation: {
    name: "eap_workspace",
    exposes: {
      "./entry": "./src/entry.ts",
    },
  },
  vite: {
    root: import.meta.dirname,
    server: { port: 5183 },
    preview: { port: 4183 },
  },
}));
