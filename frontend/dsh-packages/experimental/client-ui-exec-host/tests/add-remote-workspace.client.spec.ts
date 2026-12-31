// @vitest-environment jsdom
import { createApp, h, shallowRef, nextTick } from "vue";
import { it, expect, vi, onTestFinished } from "vite-plus/test";
import { AddRemoteWorkspace } from "../src/client/AddRemoteWorkspace.tsx";
import { en } from "../src/client/locales.ts";

function bench(handles: string[]) {
  const root = document.body.appendChild(document.createElement("div"));
  const hosts = shallowRef(handles.map((handle) => ({ handle, displayName: "Linux" })));
  const connect = vi.fn(async () => ({ ok: true, value: undefined }));
  const adopt = vi.fn(async () => true);
  const createWorkspace = vi.fn(async () => ({ ok: true, value: { path: "/placeholder" } }));
  const factory = vi.fn(
    (
      _name: string,
      input: { title: string; onOpen: (path: string) => void; onClose: () => void },
    ) => h("button", { id: "pick", onClick: () => input.onOpen("/remote") }, input.title),
  );
  const app = createApp(() =>
    h(AddRemoteWorkspace, {
      busy: false,
      adopt,
      connect,
      createWorkspace,
      listDirectories: vi.fn(),
      useExecHosts: () => hosts,
      renderFactorySlot: factory,
      t: (k: keyof typeof en, p?: { host: string }) => en[k].replace("{host}", p?.host ?? ""),
    }),
  );
  app.mount(root);
  onTestFinished(() => {
    app.unmount();
    root.remove();
  });
  root.querySelector("button")!.click();
  return { adopt, connect, createWorkspace, factory, root };
}
it("opens the only host directly then adopts the confirmed directory", async () => {
  const b = bench(["a"]);
  await vi.waitFor(() => expect(b.root.querySelector("#pick")?.textContent).toContain("Linux"));
  expect(b.connect).toHaveBeenCalledOnce();
  b.root.querySelector<HTMLButtonElement>("#pick")!.click();
  await vi.waitFor(() => expect(b.adopt).toHaveBeenCalledWith("/placeholder"));
  expect(b.createWorkspace).toHaveBeenCalledExactlyOnceWith("a", "/remote");
  expect(b.root.querySelector("#pick")).toBeNull();
});
it("disambiguates duplicate names and returns to host selection after cancel", async () => {
  const b = bench(["a", "b"]);
  await nextTick();
  const choices = () => document.querySelectorAll<HTMLButtonElement>("[role=dialog] li button");
  expect(choices()[1]?.textContent).toContain("b");
  choices()[1]!.click();
  await vi.waitFor(() => expect(b.factory).toHaveBeenCalled());
  expect(b.connect).toHaveBeenCalledWith("b", expect.anything(), expect.any(Function));
  b.factory.mock.calls[0]![1].onClose();
  await nextTick();
  expect(choices()).toHaveLength(2);
  expect(b.adopt).not.toHaveBeenCalled();
});
