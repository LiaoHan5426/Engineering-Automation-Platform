import { describe, expect, it, vi } from "vite-plus/test";
import { ref } from "vue";
import type { PortalTabItem } from "../PortalTabBar.vue";
import { usePortalTabs } from "../usePortalTabs.ts";

describe("usePortalTabs", () => {
  it("opens, pins, and protects pinned tabs during batch close", () => {
    const activeKey = ref("workspace:/");
    const onSelect = vi.fn<(tab: PortalTabItem) => void>((tab) => {
      activeKey.value = tab.key;
    });
    const {
      visibleTabs,
      ensureTab,
      togglePinTab,
      closeLeftTabs,
      closeRightTabs,
      closeOtherTabs,
      closeAllTabs,
      closeTab,
    } = usePortalTabs({ activeKey, onSelect });

    const t1: PortalTabItem = { key: "workspace:/", appId: "workspace", path: "/", title: "对话" };
    const t2: PortalTabItem = {
      key: "workspace:/prototype",
      appId: "workspace",
      path: "/prototype",
      title: "原型",
    };
    const t3: PortalTabItem = {
      key: "workbench:/",
      appId: "workbench",
      path: "/",
      title: "工作台",
    };

    ensureTab(t1);
    ensureTab(t2);
    ensureTab(t3);
    expect(visibleTabs.value).toHaveLength(3);

    // Pin t2 -> sorted to front
    togglePinTab(t2);
    expect(visibleTabs.value[0]?.key).toBe(t2.key);
    expect(visibleTabs.value[0]?.pinned).toBe(true);

    // Pinned tab cannot be closed directly
    closeTab(t2);
    expect(visibleTabs.value).toHaveLength(3);

    // Close right of t1 removes t3
    closeRightTabs(t1);
    expect(visibleTabs.value.map((t) => t.key)).toEqual([t2.key, t1.key]);

    // Re-add t3, close left of t3 removes t1 but keeps pinned t2
    ensureTab(t3);
    closeLeftTabs(t3);
    expect(visibleTabs.value.map((t) => t.key)).toEqual([t2.key, t3.key]);

    // Close others around t2 removes t3
    closeOtherTabs(t2);
    expect(visibleTabs.value.map((t) => t.key)).toEqual([t2.key]);

    // Re-add t1 and closeAllTabs keeps pinned t2
    ensureTab(t1);
    closeAllTabs();
    expect(visibleTabs.value.map((t) => t.key)).toEqual([t2.key]);
  });
});
