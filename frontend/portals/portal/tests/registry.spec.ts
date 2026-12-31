import { describe, expect, it, vi } from "vite-plus/test";
import { createPortalRegistry, createModuleManager } from "../src/shell/registry.ts";

const next = { id: "console", version: "2", entry: "http://127.0.0.1:5181/v2.js" };
function setup() {
  const registry = createPortalRegistry();
  const read = vi.fn<() => Promise<(typeof next)[]>>().mockResolvedValue([next]);
  const reload = vi.fn<(id: string) => Promise<void>>().mockResolvedValue(undefined);
  const manager = createModuleManager(registry, read, reload, "https://portal.example/");
  return { registry, manager, read, reload };
}

describe("portal module authority", () => {
  it("loads the manifest independently of mock mode into the same permission-aware registry", async () => {
    const { registry, manager } = setup();
    await manager.initialize();
    expect(registry.get("console")).toMatchObject({ permission: "console", mount: nextMount() });
    expect(registry.get("workbench")?.permission).toBe("workbench");
  });
  it("restores the previous version and entry if activation fails", async () => {
    const { registry, manager, reload } = setup();
    const old = registry.get("console");
    reload.mockRejectedValueOnce(new Error("offline"));
    await expect(manager.activate(next)).rejects.toThrow("offline");
    expect(registry.get("console")).toEqual(old);
    await manager.activate(next);
    expect(registry.get("console")?.mount).toMatchObject(nextMount());
  });
  it("rejects forged notifications and untrusted module origins", async () => {
    const { manager, read, reload } = setup();
    await expect(manager.activate({ ...next, version: "3" })).rejects.toThrow("not confirmed");
    const invalid = { ...next, entry: "https://other.example/entry.js" };
    read.mockResolvedValue([invalid]);
    await expect(manager.activate(invalid)).rejects.toThrow("Invalid module entry");
    expect(reload).not.toHaveBeenCalled();
  });
});

function nextMount() {
  return { entry: next.entry, version: next.version };
}
