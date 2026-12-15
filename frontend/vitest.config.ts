import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite-plus";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      "@deepseek-ai/dsh-client-modules/client": fileURLToPath(
        import.meta.resolve("@eap/dsh-pack/vitest-client-modules-shim"),
      ),
      "@deepseek-ai/dsh-client-ui-slots/client": resolve(
        import.meta.dirname,
        "dsh-packages/client/ui-slots/src/client/index.ts",
      ),
      "@deepseek-ai/dsh-client-ui-primitives/client": resolve(
        import.meta.dirname,
        "dsh-packages/vue-ui/primitives/src/client/index.ts",
      ),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["@eap/dsh-pack/test-dom-environment"],
    include: ["dsh-packages/*/*/tests/**/*.spec.{ts,tsx}", "packages/*/tests/**/*.spec.{ts,tsx}"],
    exclude: ["**/node_modules/**", "**/dist/**", "**/lib/**"],
  },
});
