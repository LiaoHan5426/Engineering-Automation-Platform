import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [vue()],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/__tests__/setup.ts"],
    include: ["src/**/__tests__/**/*.test.ts"],
    coverage: {
      include: ["src/**/*.{ts,vue}"],
      exclude: ["src/**/__tests__/**"],
      reportsDirectory: "./coverage",
    },
  },
});
