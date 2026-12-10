import { defineConfig } from "vite-plus";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./internal/dsh-pack/test-dom-environment.ts"],
    include: [
      "dsh-packages/*/*/tests/**/*.spec.{ts,tsx}",
      "packages/*/tests/**/*.spec.{ts,tsx}",
    ],
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/lib/**",
    ],
  },
});
