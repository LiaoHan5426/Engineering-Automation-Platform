// @vitest-environment jsdom
import { effectScope, reactive, nextTick } from "vue";
import { expect, it, vi } from "vite-plus/test";
import { RemoteError } from "@deepseek-ai/dsh-typert-protocol";
import { useWorkspaceFlow } from "../src/client/workspace-flow.ts";

const host = { handle: "alpha", displayName: "Alpha" };
function bench() {
  const scope = effectScope();
  const end = vi.fn();
  const props = reactive({
    busy: false,
    adopt: vi.fn(async () => true),
    createWorkspace: vi.fn(async () => ({ ok: true as const, value: { path: "/local" } })),
    listDirectories: vi.fn(async () => ({
      ok: true as const,
      value: {
        path: "/home",
        root: "/",
        home: "/home",
        directories: [],
        crumbs: [],
        truncated: false,
      },
    })),
    t: (key: string) => key,
  });
  const flow = scope.run(() => useWorkspaceFlow(props, end))!;
  flow.enter(host);
  return { scope, end, props, flow };
}

it("adopts the Host placeholder once, only when the header is available", async () => {
  const { props, flow, end, scope } = bench();
  const pending = flow.openDirectory("/remote");
  const duplicate = flow.openDirectory("/duplicate");
  props.busy = true;
  await duplicate;
  await nextTick();
  expect(props.createWorkspace).toHaveBeenCalledExactlyOnceWith("alpha", "/remote");
  expect(props.adopt).not.toHaveBeenCalled();
  props.busy = false;
  await pending;
  expect(props.adopt).toHaveBeenCalledExactlyOnceWith("/local");
  expect(end).toHaveBeenCalledOnce();
  scope.stop();
});

it("ignores stale initial reads and creation after changing hosts", async () => {
  const { props, flow, end, scope } = bench();
  props.listDirectories.mockRejectedValueOnce(new Error("disconnected"));
  const read = flow.listDirectory();
  const create = flow.openDirectory("/remote");
  flow.enter({ handle: "beta", displayName: "Beta" });
  await expect(read).rejects.toThrow("disconnected");
  await create;
  expect(flow.selected.value?.handle).toBe("beta");
  expect(flow.notice.value).toBeUndefined();
  expect(props.adopt).not.toHaveBeenCalled();
  expect(end).not.toHaveBeenCalled();
  scope.stop();
});

it("reports an initial read failure but keeps an open browser on navigation failure", async () => {
  const { props, flow, scope } = bench();
  props.listDirectories.mockRejectedValueOnce(new Error("gone"));
  await expect(flow.listDirectory("/missing")).rejects.toThrow("directoryReadFailed");
  expect(flow.selected.value).toEqual(host);
  props.listDirectories.mockRejectedValueOnce(new Error("offline"));
  await expect(flow.listDirectory()).rejects.toThrow("hostReadFailed");
  expect(flow.selected.value).toBeUndefined();
  expect(flow.notice.value).toBe("hostReadFailed");
  scope.stop();
});

it("does not adopt a pending workspace after disposal", async () => {
  const { props, flow, end, scope } = bench();
  const pending = flow.openDirectory("/remote");
  props.busy = true;
  await nextTick();
  scope.stop();
  await pending;
  expect(props.adopt).not.toHaveBeenCalled();
  expect(end).not.toHaveBeenCalled();
});

it("reopens the failed folder on retry and forwards cancellation to the browser", async () => {
  const { props, flow, scope } = bench();
  props.createWorkspace.mockRejectedValueOnce(
    new RemoteError("execHostOption/workspace-failed", "failed", { host: "alpha", cwd: "/remote" }),
  );
  await flow.openDirectory("/remote");
  expect(flow.notice.value).toBe("workspaceLocalFailed");
  flow.enter(host);
  const controller = new AbortController();
  expect(await flow.listDirectory(undefined, controller.signal)).toMatchObject({
    entries: [],
    path: "/home",
  });
  expect(props.listDirectories).toHaveBeenCalledExactlyOnceWith(
    "alpha",
    "/remote",
    controller.signal,
  );
  controller.abort();
  await expect(flow.listDirectory(undefined, controller.signal)).rejects.toMatchObject({
    name: "AbortError",
  });
  expect(flow.notice.value).toBeUndefined();
  scope.stop();
});
