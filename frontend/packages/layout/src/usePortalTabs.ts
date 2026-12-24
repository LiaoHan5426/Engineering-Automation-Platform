import { computed, ref, type Ref } from "vue";
import type { PortalTabItem } from "./PortalTabBar.vue";

export interface UsePortalTabsOptions {
  activeKey: Ref<string>;
  onSelect: (tab: PortalTabItem) => void;
  filterVisible?: (tab: PortalTabItem) => boolean;
}

/**
 * Manages multi-tab state (open, pin/unpin, close, close-left/right/others/all)
 * for portal shells using `PortalTabBar`.
 */
export function usePortalTabs(options: UsePortalTabsOptions) {
  const tabs = ref<PortalTabItem[]>([]);

  const visibleTabs = computed(() =>
    options.filterVisible ? tabs.value.filter(options.filterVisible) : tabs.value,
  );

  function ensureTab(tab: PortalTabItem) {
    if (!tabs.value.some((t) => t.key === tab.key)) {
      tabs.value.push(tab);
    }
  }

  function ensureActiveAfterBatch() {
    const visible = visibleTabs.value;
    if (visible.length === 0) return;
    if (!visible.some((t) => t.key === options.activeKey.value)) {
      options.onSelect(visible[visible.length - 1]!);
    }
  }

  function closeTab(tab: PortalTabItem) {
    if (tab.pinned) return;
    const idx = tabs.value.findIndex((t) => t.key === tab.key);
    if (idx === -1 || visibleTabs.value.length <= 1) return;
    tabs.value.splice(idx, 1);
    if (options.activeKey.value === tab.key) {
      const visible = visibleTabs.value;
      const next = visible[Math.min(idx, visible.length - 1)] ?? visible[0];
      if (next) options.onSelect(next);
    }
  }

  function togglePinTab(tab: PortalTabItem) {
    const target = tabs.value.find((t) => t.key === tab.key);
    if (!target) return;
    target.pinned = !target.pinned;
    tabs.value.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  }

  function closeLeftTabs(tab: PortalTabItem) {
    const visible = visibleTabs.value;
    const idx = visible.findIndex((t) => t.key === tab.key);
    if (idx <= 0) return;
    const removeKeys = new Set(
      visible
        .slice(0, idx)
        .filter((t) => !t.pinned)
        .map((t) => t.key),
    );
    tabs.value = tabs.value.filter((t) => !removeKeys.has(t.key));
    ensureActiveAfterBatch();
  }

  function closeRightTabs(tab: PortalTabItem) {
    const visible = visibleTabs.value;
    const idx = visible.findIndex((t) => t.key === tab.key);
    if (idx === -1 || idx >= visible.length - 1) return;
    const removeKeys = new Set(
      visible
        .slice(idx + 1)
        .filter((t) => !t.pinned)
        .map((t) => t.key),
    );
    tabs.value = tabs.value.filter((t) => !removeKeys.has(t.key));
    ensureActiveAfterBatch();
  }

  function closeOtherTabs(tab: PortalTabItem) {
    const visibleKeys = new Set(visibleTabs.value.map((t) => t.key));
    tabs.value = tabs.value.filter(
      (t) => !visibleKeys.has(t.key) || t.key === tab.key || Boolean(t.pinned),
    );
    ensureActiveAfterBatch();
  }

  function closeAllTabs() {
    const visibleKeys = new Set(visibleTabs.value.map((t) => t.key));
    const fallback = visibleTabs.value[0];
    tabs.value = tabs.value.filter(
      (t) => !visibleKeys.has(t.key) || Boolean(t.pinned) || t.key === fallback?.key,
    );
    ensureActiveAfterBatch();
  }

  return {
    tabs,
    visibleTabs,
    ensureTab,
    closeTab,
    togglePinTab,
    closeLeftTabs,
    closeRightTabs,
    closeOtherTabs,
    closeAllTabs,
  };
}
