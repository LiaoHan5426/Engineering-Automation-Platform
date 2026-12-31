import { defineConfig } from "vite-plus";
import { fmtConfig } from "@eap/oxfmt-config";
import { lintConfig, mirrorWarnings } from "@eap/oxlint-config";
import { readFileSync, lstatSync } from "node:fs";
import { resolve } from "node:path";

const { migrationManifest, mirroredPackages } = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "upstream-lock.json"), "utf8"),
);
const { mirrorLint } = JSON.parse(
  readFileSync(resolve(import.meta.dirname, migrationManifest), "utf8"),
);
const reviewed = mirrorWarnings(mirrorLint, mirroredPackages, (file) => {
  const path = resolve(import.meta.dirname, file);
  return lstatSync(path, { throwIfNoEntry: false })?.isFile()
    ? readFileSync(path, "utf8")
    : undefined;
});

export default defineConfig({
  fmt: fmtConfig,
  lint: { ...lintConfig, overrides: [...(lintConfig.overrides ?? []), ...reviewed] },
  staged: {
    "*.{ts,tsx,vue,js,mjs}": "vp check --fix",
  },
  run: {
    cache: {
      scripts: false,
      tasks: true,
    },
  },
});
