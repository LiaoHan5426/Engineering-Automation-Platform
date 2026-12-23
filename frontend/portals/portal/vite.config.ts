import { definePortalConfig } from "@eap/vite-config";

export default definePortalConfig(async () => ({
  application: {
    pages: {
      index: "index.html",
      login: "src/login/index.html",
    },
    appLoading: { title: "EAP Portal", exclude: ["login"] },
    injectMetadata: true,
  },
  federation: {
    name: "eap_portal",
    shared: ["@eap/ui", "@eap/stores", "@eap/access"],
  },
  vite: {
    root: import.meta.dirname,
    server: { port: 5180 },
    preview: { port: 4180 },
    build: { assetsDir: "portal-assets" },
  },
}));
