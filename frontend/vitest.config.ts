import { resolve } from "node:path";
import { defineConfig } from "vite-plus";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      "@deepseek-ai/dsh-client-modules/client": resolve(
        import.meta.dirname,
        "internal/dsh-pack/vitest-client-modules-shim.ts",
      ),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./internal/dsh-pack/test-dom-environment.ts"],
    include: ["dsh-packages/*/*/tests/**/*.spec.{ts,tsx}", "packages/*/tests/**/*.spec.{ts,tsx}"],
    exclude: ["**/node_modules/**", "**/dist/**", "**/lib/**"],
  },
});
