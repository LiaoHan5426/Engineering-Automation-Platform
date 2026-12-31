import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: {
      cli: "src/cli.ts",
    },
    format: "esm",
    target: "node24",
    platform: "node",
    dts: false,
    sourcemap: true,
    clean: true,
    outDir: "dist",
    deps: {
      alwaysBundle: ["@eap/node-utils", "tar", "yaml"],
    },
  },
  run: {
    tasks: {
      stub: {
        command: "vp pack",
        cache: true,
      },
    },
  },
});
