import { expect, test, vi } from "vite-plus/test";

const run = vi.hoisted(() => vi.fn<typeof import("@eap/node-utils").execa>());
vi.mock("@eap/node-utils", () => ({
  resolveFrontendPaths: () => ({ frontendRoot: process.cwd() }),
  execa: run,
}));

vi.mock("node:fs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:fs")>()),
  existsSync: () => true,
}));

import { ensureWebArtifactsReady } from "../src/dev-web.ts";

test("every startup checks the cached workspace graph and propagates build failures", async () => {
  await ensureWebArtifactsReady();
  expect(run).toHaveBeenCalledWith(
    "vp",
    ["run", "-r", "stub"],
    expect.objectContaining({ cwd: process.cwd() }),
  );
  run.mockRejectedValueOnce(new Error("client build failed"));
  await expect(ensureWebArtifactsReady()).rejects.toThrow("client build failed");
});
