import { defineModuleConfig } from "@eap/vite-config";

export default defineModuleConfig(async () => ({
  federation: {
    name: "eap_admin",
    exposes: {
      "./entry": "./src/entry.ts",
    },
  },
  vite: {
    root: import.meta.dirname,
    server: { port: 5182 },
    preview: { port: 4182 },
  },
}));
