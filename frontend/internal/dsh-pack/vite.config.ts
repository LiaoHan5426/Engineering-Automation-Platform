import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: {
      cli: "src/cli.ts",
      "pack.client": "src/pack.client.ts",
      "client-build-environment": "src/client-build-environment.ts",
      "web-product-bundle-isolation": "src/web-product-bundle-isolation.ts",
      "bundle-input-isolation": "src/bundle-input-isolation.ts",
      "experimental-package-policy": "src/experimental-package-policy.ts",
      "test-dom-environment": "src/test-dom-environment.ts",
      "vitest-client-modules-shim": "src/vitest-client-modules-shim.ts",
    },
    format: "esm",
    target: "node24",
    platform: "node",
    dts: false,
    sourcemap: true,
    clean: true,
    outDir: "dist",
    deps: {
      neverBundle: ["@vue/compiler-sfc", "execa", "lightningcss", "vite-plus", /^vite-plus\//],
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
