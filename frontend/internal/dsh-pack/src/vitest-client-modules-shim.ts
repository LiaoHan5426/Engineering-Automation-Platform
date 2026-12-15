/**
 * Vitest ESM bridge for `@deepseek-ai/dsh-client-modules/lib/client.js`.
 * The tarball ships `lib/client.js` wrapped in `window.__ModuleLoader__.load(...)`,
 * while `src/client/system.ts` in 0.2.2-rc.5 lags behind `lib/client.js`.
 */
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import type * as ClientModules from "@deepseek-ai/dsh-client-modules/client";

const require = createRequire(
  resolve(import.meta.dirname, "../../../dsh-packages/client/ui-renderer-vue/package.json"),
);
const pkgRoot = dirname(require.resolve("@deepseek-ai/dsh-client-modules/package.json"));
const clientBundlePath = join(pkgRoot, "lib/client.js");

interface Registration {
  factory: (req: (spec: string) => unknown) => typeof ClientModules;
}

let captured: Registration | undefined;
const target = globalThis as { __ModuleLoader__?: { load: (reg: Registration) => void } };
const previous = target.__ModuleLoader__;
target.__ModuleLoader__ = {
  load(reg: Registration) {
    captured = reg;
  },
};

try {
  require(clientBundlePath);
} finally {
  if (previous === undefined) {
    delete target.__ModuleLoader__;
  } else {
    target.__ModuleLoader__ = previous;
  }
}

if (captured === undefined) {
  throw new Error(
    "vitest-client-modules-shim: failed to capture @deepseek-ai/dsh-client-modules/lib/client.js",
  );
}

const exportsObj = captured.factory(() => {
  throw new Error("vitest-client-modules-shim: unexpected require() during bootstrap");
});

export const {
  ClientModuleSystem,
  apply,
  createClientModuleSystem,
  exactPackageSpecifier,
  inject,
  parseBootManifest,
  parseDshClient,
  stripClientSuffix,
  tearDownEntryFiber,
} = exportsObj;
