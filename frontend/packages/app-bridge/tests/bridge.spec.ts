import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  BRIDGE_CHANNEL,
  BridgeRequestError,
  BridgeTimeoutError,
  createChildBridge,
  createHostBridge,
  type BridgeMessageEvent,
  type ChildHandlers,
  type DropReason,
  type HostHandlers,
} from "../src/index.ts";

type Listener = (event: BridgeMessageEvent) => void;
type Handler<T, K extends keyof T> = NonNullable<T[K]>;

/**
 * Minimal window model: `a.handleFor(b)` is the object `b` holds to reach `a`
 * (iframe.contentWindow or window.parent). Handles are stable per pair, so a
 * received `event.source` is identical to the handle the receiver registered.
 */
class FakeWindow {
  readonly listeners = new Set<Listener>();
  private readonly handles = new Map<
    FakeWindow,
    { postMessage: (data: unknown, targetOrigin: string) => void }
  >();

  constructor(readonly origin: string) {}

  handleFor(viewer: FakeWindow) {
    let handle = this.handles.get(viewer);
    if (handle === undefined) {
      handle = {
        postMessage: (data, targetOrigin) => {
          if (targetOrigin !== "*" && targetOrigin !== this.origin) return;
          this.deliver({
            data: structuredClone(data),
            origin: viewer.origin,
            source: viewer.handleFor(this),
          });
        },
      };
      this.handles.set(viewer, handle);
    }
    return handle;
  }

  deliver(event: BridgeMessageEvent): void {
    queueMicrotask(() => {
      for (const listener of this.listeners) listener(event);
    });
  }

  addEventListener(_type: "message", listener: Listener): void {
    this.listeners.add(listener);
  }

  removeEventListener(_type: "message", listener: Listener): void {
    this.listeners.delete(listener);
  }
}

const SHELL_ORIGIN = "https://tools.example";
const context = { theme: "dark", locale: "zh-CN", user: { id: "u-1", name: "Ada" } };

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function setup(options: { childOrigin?: string; registeredOrigin?: string } = {}) {
  const shell = new FakeWindow(SHELL_ORIGIN);
  const frame = new FakeWindow(options.childOrigin ?? SHELL_ORIGIN);
  const drops: Array<{ side: string; reason: DropReason }> = [];
  const hostHandlers = {
    "app:ready": vi.fn<Handler<HostHandlers, "app:ready">>(() => context),
    confirm: vi.fn<Handler<HostHandlers, "confirm">>(async () => ({ confirmed: true })),
    "tab:open": vi.fn<Handler<HostHandlers, "tab:open">>(),
    "route:changed": vi.fn<Handler<HostHandlers, "route:changed">>(),
  };
  const host = createHostBridge({
    self: shell,
    handlers: hostHandlers,
    onDrop: (reason) => drops.push({ side: "host", reason }),
  });
  const unregister = host.register({
    appId: "console",
    origin: options.registeredOrigin ?? frame.origin,
    window: frame.handleFor(shell),
  });
  const childHandlers = {
    "theme:changed": vi.fn<Handler<ChildHandlers, "theme:changed">>(),
    "route:navigate": vi.fn<Handler<ChildHandlers, "route:navigate">>(),
  };
  const child = createChildBridge({
    appId: "console",
    self: frame,
    parent: shell.handleFor(frame),
    parentOrigin: SHELL_ORIGIN,
    handlers: childHandlers,
    timeoutMs: 50,
    onDrop: (reason) => drops.push({ side: "child", reason }),
  });
  return { shell, frame, host, child, hostHandlers, childHandlers, drops, unregister };
}

const disposers: Array<() => void> = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
});

function track<T extends { host: { dispose(): void }; child: { dispose(): void } }>(env: T): T {
  disposers.push(
    () => env.host.dispose(),
    () => env.child.dispose(),
  );
  return env;
}

function envelope(overrides: Record<string, unknown> = {}) {
  return {
    channel: BRIDGE_CHANNEL,
    v: 1,
    id: "m-1",
    appId: "console",
    type: "tab:open",
    payload: { appId: "reports" },
    ...overrides,
  };
}

describe("handshake and requests", () => {
  it("resolves ready() with the context returned by the shell", async () => {
    const { child, hostHandlers } = track(setup());

    await expect(child.ready()).resolves.toEqual(context);
    expect(hostHandlers["app:ready"]).toHaveBeenCalledWith({}, { appId: "console" });
  });

  it("returns confirm replies to the requesting child", async () => {
    const { child, hostHandlers } = track(setup());

    await expect(child.request("confirm", { title: "Delete", message: "Sure?" })).resolves.toEqual({
      confirmed: true,
    });
    expect(hostHandlers.confirm).toHaveBeenCalledWith(
      { title: "Delete", message: "Sure?" },
      { appId: "console" },
    );
  });

  it("rejects the request when the shell handler throws", async () => {
    const { child, hostHandlers } = track(setup());
    hostHandlers.confirm.mockRejectedValueOnce(new Error("dialog busy"));

    await expect(child.request("confirm", { title: "t", message: "m" })).rejects.toThrow(
      BridgeRequestError,
    );
  });

  it("rejects with a timeout when nobody answers", async () => {
    const frame = new FakeWindow(SHELL_ORIGIN);
    const silentParent = new FakeWindow(SHELL_ORIGIN);
    const child = createChildBridge({
      appId: "console",
      self: frame,
      parent: silentParent.handleFor(frame),
      parentOrigin: SHELL_ORIGIN,
      timeoutMs: 20,
    });
    disposers.push(() => child.dispose());

    await expect(child.ready()).rejects.toThrow(BridgeTimeoutError);
  });
});

describe("events", () => {
  it("delivers child events to shell handlers with the sender appId", async () => {
    const { child, hostHandlers } = track(setup());

    child.send("tab:open", { appId: "reports", path: "/daily" });
    await flush();

    expect(hostHandlers["tab:open"]).toHaveBeenCalledWith(
      { appId: "reports", path: "/daily" },
      { appId: "console" },
    );
  });

  it("delivers shell posts and broadcasts to the child", async () => {
    const { host, childHandlers } = track(setup());

    host.post("console", "route:navigate", { path: "/users" });
    host.broadcast("theme:changed", { theme: "light" });
    await flush();

    expect(childHandlers["route:navigate"]).toHaveBeenCalledWith({ path: "/users" });
    expect(childHandlers["theme:changed"]).toHaveBeenCalledWith({ theme: "light" });
  });

  it("targets the registered origin, so a wrongly registered app receives nothing", async () => {
    const { host, childHandlers } = track(setup({ registeredOrigin: "https://other.example" }));

    host.post("console", "route:navigate", { path: "/users" });
    await flush();

    expect(childHandlers["route:navigate"]).not.toHaveBeenCalled();
  });

  it("stops delivering after unregister", async () => {
    const { child, hostHandlers, unregister, drops } = track(setup());
    unregister();

    child.send("route:changed", { path: "/x" });
    await flush();

    expect(hostHandlers["route:changed"]).not.toHaveBeenCalled();
    expect(drops).toContainEqual({ side: "host", reason: "unknown-source" });
  });
});

describe("host validation", () => {
  it("drops messages from windows that were never registered", async () => {
    const { shell, hostHandlers, drops } = track(setup());
    const impostor = new FakeWindow(SHELL_ORIGIN);

    shell.handleFor(impostor).postMessage(envelope(), SHELL_ORIGIN);
    await flush();

    expect(hostHandlers["tab:open"]).not.toHaveBeenCalled();
    expect(drops).toContainEqual({ side: "host", reason: "unknown-source" });
  });

  it("drops messages whose origin differs from the registered origin", async () => {
    const { shell, frame, hostHandlers, drops } = track(setup());

    shell.deliver({
      data: envelope(),
      origin: "https://evil.example",
      source: frame.handleFor(shell),
    });
    await flush();

    expect(hostHandlers["tab:open"]).not.toHaveBeenCalled();
    expect(drops).toContainEqual({ side: "host", reason: "origin-mismatch" });
  });

  it.each<[string, Record<string, unknown>, DropReason]>([
    ["another appId", { appId: "reports" }, "app-mismatch"],
    ["an unsupported version", { v: 2 }, "version"],
    ["an unknown type", { type: "store:sync" }, "unknown-type"],
    ["an invalid payload", { payload: { appId: 42 } }, "invalid-payload"],
    ["a malformed envelope", { id: 7 }, "malformed"],
  ])("drops envelopes with %s", async (_label, overrides, reason) => {
    const { shell, frame, hostHandlers, drops } = track(setup());

    shell.handleFor(frame).postMessage(envelope(overrides), SHELL_ORIGIN);
    await flush();

    expect(hostHandlers["tab:open"]).not.toHaveBeenCalled();
    expect(drops).toContainEqual({ side: "host", reason });
  });

  it("ignores postMessage traffic that does not belong to the bridge", async () => {
    const { shell, frame, drops } = track(setup());

    shell.handleFor(frame).postMessage({ hello: "world" }, SHELL_ORIGIN);
    await flush();

    expect(drops).toEqual([]);
  });
});

describe("child validation", () => {
  it("drops shell-side messages that do not come from the parent", async () => {
    const { frame, childHandlers, drops } = track(setup());
    const sibling = new FakeWindow(SHELL_ORIGIN);

    frame
      .handleFor(sibling)
      .postMessage(envelope({ type: "route:navigate", payload: { path: "/x" } }), SHELL_ORIGIN);
    await flush();

    expect(childHandlers["route:navigate"]).not.toHaveBeenCalled();
    expect(drops).toContainEqual({ side: "child", reason: "unknown-source" });
  });
});

describe("standalone mode", () => {
  it("answers locally when the child has no parent frame", async () => {
    const frame = new FakeWindow(SHELL_ORIGIN);
    const child = createChildBridge({
      appId: "console",
      self: frame,
      parent: undefined,
      parentOrigin: SHELL_ORIGIN,
      standalone: { context, confirm: async () => true },
    });
    disposers.push(() => child.dispose());

    expect(child.standalone).toBe(true);
    await expect(child.ready()).resolves.toEqual(context);
    await expect(child.request("confirm", { title: "t", message: "m" })).resolves.toEqual({
      confirmed: true,
    });
    expect(() => child.send("route:changed", { path: "/" })).not.toThrow();
  });
});

describe("dispose", () => {
  it("rejects pending requests and stops listening", async () => {
    const frame = new FakeWindow(SHELL_ORIGIN);
    const silentParent = new FakeWindow(SHELL_ORIGIN);
    const child = createChildBridge({
      appId: "console",
      self: frame,
      parent: silentParent.handleFor(frame),
      parentOrigin: SHELL_ORIGIN,
      timeoutMs: 1_000,
    });

    const pending = child.ready();
    child.dispose();

    await expect(pending).rejects.toThrow(/disposed/);
    expect(frame.listeners.size).toBe(0);
  });

  it("removes the shell listener", () => {
    const { shell, host, child } = setup();
    expect(shell.listeners.size).toBe(1);

    host.dispose();
    child.dispose();

    expect(shell.listeners.size).toBe(0);
  });
});
