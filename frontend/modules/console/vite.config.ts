import { defineModuleConfig } from "@eap/vite-config";

export default defineModuleConfig(async () => ({
  federation: {
    name: "eap_console",
    exposes: {
      "./entry": "./src/entry.ts",
    },
    shared: ["@eap/ui", "@eap/stores", "@eap/access"],
  },
  vite: {
    root: import.meta.dirname,
    server: { port: 5181 },
    preview: { port: 4181 },
  },
}));
