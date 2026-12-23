import { defineLibraryConfig } from "@eap/vite-config";

export default defineLibraryConfig(() => ({
  vite: {
    test: {
      setupFiles: ["./src/__tests__/setup.ts"],
    },
  },
}));
