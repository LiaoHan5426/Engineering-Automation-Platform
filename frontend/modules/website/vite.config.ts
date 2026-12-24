import { defineModuleConfig } from "@eap/vite-config";

export default defineModuleConfig(async () => ({
  federation: {
    name: "eap_website",
    exposes: {
      "./entry": "./src/entry.ts",
    },
  },
  vite: {
    root: import.meta.dirname,
    server: { port: 5184 },
    preview: { port: 4184 },
  },
}));
