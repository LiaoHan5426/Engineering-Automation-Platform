<script setup lang="ts">
import { computed, ref } from "vue";
import { MenuContext, MenuDropdown, type MenuDropdownItem } from "@eap/ui";

export interface PortalTabItem {
  key: string;
  appId: string;
  path: string;
  title: string;
  pinned?: boolean;
}

const props = defineProps<{
  tabs: readonly PortalTabItem[];
  activeKey: string;
  maximized: boolean;
}>();

const emit = defineEmits<{
  select: [tab: PortalTabItem];
  close: [tab: PortalTabItem];
  togglePin: [tab: PortalTabItem];
  refresh: [tab: PortalTabItem];
  toggleMaximize: [];
  openNewWindow: [tab: PortalTabItem];
  closeLeft: [tab: PortalTabItem];
  closeRight: [tab: PortalTabItem];
  closeOthers: [tab: PortalTabItem];
  closeAll: [];
}>();

const refreshing = ref(false);

const activeTab = computed(
  () => props.tabs.find((t) => t.key === props.activeKey) ?? props.tabs[0] ?? null,
);

function buildMenuItems(tab: PortalTabItem): MenuDropdownItem[] {
  const index = props.tabs.findIndex((t) => t.key === tab.key);
  const canClose = !tab.pinned && props.tabs.length > 1;
  const canCloseLeft = index > 0 && props.tabs.slice(0, index).some((t) => !t.pinned);
  const canCloseRight =
    index !== -1 &&
    index < props.tabs.length - 1 &&
    props.tabs.slice(index + 1).some((t) => !t.pinned);
  const canCloseOthers = props.tabs.some((t) => t.key !== tab.key && !t.pinned);
  const canCloseAll = props.tabs.some((t) => !t.pinned) && props.tabs.length > 1;

  return [
    { label: "关闭", value: "close", disabled: !canClose },
    { label: tab.pinned ? "取消固定" : "固定标签", value: "toggle-pin" },
    { label: props.maximized ? "还原" : "最大化", value: "toggle-maximize" },
    { label: "重新加载", value: "refresh" },
    { label: "在新窗口打开", value: "open-new-window" },
    {
      label: "关闭左侧标签页",
      value: "close-left",
      disabled: !canCloseLeft,
      separatorBefore: true,
    },
    { label: "关闭右侧标签页", value: "close-right", disabled: !canCloseRight },
    {
      label: "关闭其它标签页",
      value: "close-others",
      disabled: !canCloseOthers,
      separatorBefore: true,
    },
    { label: "关闭全部标签页", value: "close-all", disabled: !canCloseAll },
  ];
}

const activeMenuItems = computed<MenuDropdownItem[]>(() =>
  activeTab.value ? buildMenuItems(activeTab.value) : [],
);

function handleMenuAction(tab: PortalTabItem, action: string) {
  switch (action) {
    case "close":
      emit("close", tab);
      break;
    case "toggle-pin":
      emit("togglePin", tab);
      break;
    case "toggle-maximize":
      emit("toggleMaximize");
      break;
    case "refresh":
      emit("refresh", tab);
      break;
    case "open-new-window":
      emit("openNewWindow", tab);
      break;
    case "close-left":
      emit("closeLeft", tab);
      break;
    case "close-right":
      emit("closeRight", tab);
      break;
    case "close-others":
      emit("closeOthers", tab);
      break;
    case "close-all":
      emit("closeAll");
      break;
  }
}

function handleRefreshClick() {
  if (!activeTab.value) return;
  refreshing.value = true;
  emit("refresh", activeTab.value);
  window.setTimeout(() => {
    refreshing.value = false;
  }, 450);
}
</script>

<template>
  <div class="portal-tabbar" role="tablist" aria-label="打开的页面标签">
    <div class="portal-tabs-scroll">
      <MenuContext
        v-for="tab in tabs"
        :key="tab.key"
        :items="buildMenuItems(tab)"
        @select="handleMenuAction(tab, $event)"
      >
        <div
          role="tab"
          :aria-selected="tab.key === activeKey"
          class="portal-tab"
          :class="{ 'is-active': tab.key === activeKey, 'is-pinned': Boolean(tab.pinned) }"
          @click="emit('select', tab)"
        >
          <span class="tab-indicator" aria-hidden="true" />
          <svg class="tab-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect
              x="2"
              y="2.5"
              width="12"
              height="11"
              rx="2"
              stroke="currentColor"
              stroke-width="1.3"
            />
            <path d="M2 6h12" stroke="currentColor" stroke-width="1.3" />
          </svg>
          <span class="tab-title">{{ tab.title }}</span>
          <button
            v-if="tab.pinned"
            type="button"
            class="tab-action-btn"
            title="取消固定"
            aria-label="取消固定"
            @click.stop="emit('togglePin', tab)"
          >
            <svg viewBox="0 0 16 16" fill="none" width="12" height="12" aria-hidden="true">
              <path
                d="M9.8 2.5L13.5 6.2L11.7 8L10.9 7.6L8.3 10.2L8.8 11.7L7.6 12.9L5.4 10.7L2.8 13.3L2.7 13.2L5.3 10.6L3.1 8.4L4.3 7.2L5.8 7.7L8.4 5.1L8 4.3L9.8 2.5Z"
                stroke="currentColor"
                stroke-width="1.2"
                stroke-linejoin="round"
              />
            </svg>
          </button>
          <button
            v-else-if="tabs.length > 1"
            type="button"
            class="tab-action-btn"
            title="关闭标签"
            aria-label="关闭标签"
            @click.stop="emit('close', tab)"
          >
            ×
          </button>
        </div>
      </MenuContext>
    </div>

    <div class="portal-tabbar-actions">
      <MenuDropdown
        label="标签页操作"
        align="end"
        :items="activeMenuItems"
        @select="activeTab && handleMenuAction(activeTab, $event)"
      >
        <template #trigger>
          <button
            id="tabbar-more"
            type="button"
            class="tabbar-ctrl-btn"
            title="标签页操作"
            aria-label="标签页操作"
          >
            <svg viewBox="0 0 16 16" fill="none" width="14" height="14" aria-hidden="true">
              <rect
                x="2.5"
                y="2.5"
                width="4.5"
                height="4.5"
                rx="1"
                stroke="currentColor"
                stroke-width="1.3"
              />
              <rect
                x="9"
                y="2.5"
                width="4.5"
                height="4.5"
                rx="1"
                stroke="currentColor"
                stroke-width="1.3"
              />
              <rect
                x="2.5"
                y="9"
                width="4.5"
                height="4.5"
                rx="1"
                stroke="currentColor"
                stroke-width="1.3"
              />
              <rect
                x="9"
                y="9"
                width="4.5"
                height="4.5"
                rx="1"
                stroke="currentColor"
                stroke-width="1.3"
              />
            </svg>
          </button>
        </template>
      </MenuDropdown>

      <button
        id="tabbar-refresh"
        type="button"
        class="tabbar-ctrl-btn"
        :class="{ 'is-spinning': refreshing }"
        title="重新加载当前页"
        aria-label="重新加载当前页"
        @click="handleRefreshClick"
      >
        <svg viewBox="0 0 16 16" fill="none" width="14" height="14" aria-hidden="true">
          <path
            d="M13 8a5 5 0 1 1-1.35-3.42M13 2.5v2.7h-2.7"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </button>

      <button
        id="tabbar-maximize"
        type="button"
        class="tabbar-ctrl-btn"
        :title="maximized ? '退出内容区最大化 (Esc)' : '内容区最大化'"
        :aria-label="maximized ? '退出内容区最大化' : '内容区最大化'"
        @click="emit('toggleMaximize')"
      >
        <svg
          v-if="!maximized"
          viewBox="0 0 16 16"
          fill="none"
          width="14"
          height="14"
          aria-hidden="true"
        >
          <path
            d="M2.5 5.8V2.5h3.3M10.2 2.5h3.3v3.3M13.5 10.2v3.3h-3.3M5.8 13.5H2.5v-3.3"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        <svg v-else viewBox="0 0 16 16" fill="none" width="14" height="14" aria-hidden="true">
          <path
            d="M5.8 2.5v3.3H2.5M13.5 5.8h-3.3V2.5M10.2 13.5v-3.3h3.3M2.5 10.2h3.3v3.3"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.portal-tabbar {
  position: relative;
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  height: 38px;
  background: var(--eap-surface);
  border-bottom: 1px solid var(--eap-border);
  flex-shrink: 0;
  user-select: none;
}

.portal-tabs-scroll {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  padding: 4px 8px 0;
  overflow-x: auto;
  flex: 1;
  min-width: 0;
}

.portal-tabs-scroll::-webkit-scrollbar {
  height: 3px;
}

.portal-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 33px;
  padding: 0 10px 0 12px;
  border-top-left-radius: 8px;
  border-top-right-radius: 8px;
  font-size: 13px;
  color: var(--eap-muted);
  cursor: pointer;
  white-space: nowrap;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

.portal-tab:not(.is-active):hover {
  background: var(--eap-action-hover);
  color: var(--eap-text);
}

.portal-tab + .portal-tab:not(.is-active)::before {
  content: "";
  position: absolute;
  left: -1px;
  top: 8px;
  bottom: 8px;
  width: 1px;
  background: var(--eap-border);
}

.portal-tab.is-active {
  background: var(--eap-bg);
  color: var(--eap-accent);
  font-weight: 500;
  box-shadow:
    inset 1px 0 0 var(--eap-border),
    inset -1px 0 0 var(--eap-border),
    inset 0 1px 0 var(--eap-border);
}

.portal-tab.is-active::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 1px;
  background: var(--eap-bg);
}

.tab-indicator {
  position: absolute;
  left: 10px;
  right: 10px;
  top: 0;
  height: 2px;
  border-radius: 0 0 2px 2px;
  background: transparent;
  transition: background 0.15s ease;
}

.portal-tab.is-active .tab-indicator {
  background: var(--eap-accent);
}

.tab-icon {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  opacity: 0.78;
}

.tab-title {
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tab-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 13px;
  line-height: 1;
  padding: 0;
  opacity: 0.72;
}

.tab-action-btn:hover {
  opacity: 1;
  background: var(--eap-action-hover);
}

.portal-tabbar-actions {
  position: relative;
  display: flex;
  align-items: stretch;
  flex-shrink: 0;
  border-left: 1px solid var(--eap-border);
}

.tabbar-ctrl-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 100%;
  border: 0;
  border-left: 1px solid var(--eap-border);
  background: transparent;
  color: var(--eap-muted);
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}

.tabbar-ctrl-btn:first-child {
  border-left: 0;
}

.tabbar-ctrl-btn:hover {
  background: var(--eap-action-hover);
  color: var(--eap-text);
}

.tabbar-ctrl-btn.is-spinning svg {
  animation: tabbar-spin 0.45s linear;
}

@keyframes tabbar-spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
</style>
