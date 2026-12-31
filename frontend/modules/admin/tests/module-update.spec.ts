import { afterEach, expect, it, vi } from "vite-plus/test";
import { createControlPlaneApiClient, type PortalModuleRecord } from "@eap/api-client";
import { publishModule, type ModuleUpdateDetail } from "../src/module-update.ts";

const draft: PortalModuleRecord = {
  id: "console",
  name: "控制台",
  version: "1",
  entry: "/console/remoteEntry.js",
  status: "active",
};

function setup(response: Response | Error) {
  const target = new EventTarget();
  const dispatch = vi.spyOn(target, "dispatchEvent");
  const client = createControlPlaneApiClient({
    baseUrl: "https://portal.example",
    fetch: async () => {
      if (response instanceof Error) throw response;
      return response;
    },
  });
  return { target, dispatch, submit: () => publishModule(draft, client, target) };
}

afterEach(() => {
  vi.useRealTimers();
});

it.each([
  new Error("offline"),
  Response.json({ error: "denied" }, { status: 403 }),
  Response.json({}),
  Response.json({ module: { ...draft, id: "admin" } }),
  Response.json({ module: { ...draft, version: "" } }),
  Response.json({ module: { ...draft, entry: "  " } }),
])(
  "does not initiate a swap when publication fails or returns invalid data (%#)",
  async (response) => {
    const { dispatch, submit } = setup(response);
    await expect(submit()).rejects.toThrow(/发布/);
    expect(dispatch).not.toHaveBeenCalled();
  },
);

it("uses the server record and waits for shell activation before reporting success", async () => {
  const published = { ...draft, version: "1.0.0", entry: "/console/v1/remoteEntry.js" };
  const { target, submit } = setup(Response.json({ module: published }));
  const ready = Promise.withResolvers<ModuleUpdateDetail>();
  target.addEventListener("eap:module-updated", (event) => {
    ready.resolve((event as CustomEvent<ModuleUpdateDetail>).detail);
  });
  const done = vi.fn<(record: PortalModuleRecord) => void>();
  const result = submit().then(done);
  const detail = await ready.promise;
  expect(detail).toMatchObject({
    id: draft.id,
    version: published.version,
    entry: published.entry,
  });
  await Promise.resolve();
  expect(done).not.toHaveBeenCalled();
  detail.resolve();
  await result;
  expect(done).toHaveBeenCalledWith(published);
});

it("distinguishes activation failure from publication failure", async () => {
  const { target, submit } = setup(Response.json({ module: draft }));
  target.addEventListener("eap:module-updated", (event) => {
    (event as CustomEvent<ModuleUpdateDetail>).detail.reject(new Error("load failed"));
  });
  await expect(submit()).rejects.toThrow(/切换失败/);
});

it("times out if the shell never confirms activation", async () => {
  vi.useFakeTimers();
  const { submit } = setup(Response.json({ module: draft }));
  const result = submit().catch((error: unknown) => error);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(await result).toMatchObject({ message: expect.stringContaining("超时") });
});
