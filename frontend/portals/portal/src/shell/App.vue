<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, watchEffect } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  buildShellPath,
  filterMenus,
  parseShellPath,
  resolveMenuTarget,
  type MenuItem,
} from "@eap/access";
import { AppShell, PortalTabBar, usePortalTabs, type PortalTabItem } from "@eap/layout";
import { IframeHost, remoteLoadError, remoteLoading } from "@eap/portal-runtime";
import { usePreferences } from "@eap/preferences";
import { applyTheme } from "@eap/theme";
import { Badge, Button } from "@eap/ui";
import { ADMIN_MENUS, ALL_PORTAL_MENUS, WORKSPACE_MENUS } from "./menus.ts";
import { createPortalRegistry } from "./registry.ts";

type OpenTab = PortalTabItem;

const route = useRoute();
const router = useRouter();
const registry = createPortalRegistry();
const { preferences, updatePreferences } = usePreferences();

const resolvedTheme = computed(() => {
  const mode = preferences.value.theme;
  if (mode === "system") {
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return mode;
});

watchEffect(() => {
  applyTheme(resolvedTheme.value);
});

function findMenuTitle(
  items: readonly MenuItem[],
  appId: string,
  path: string,
): string | undefined {
  for (const item of items) {
    if (item.appId === appId && (item.path ?? "/") === path) {
      return item.title;
    }
    if (item.children) {
      const nested = findMenuTitle(item.children, appId, path);
      if (nested) return nested;
    }
  }
  return undefined;
}

const currentUser = ref(localStorage.getItem("eap:portal:user") || "");

const isWebsiteLanding = computed(
  () => route.path === "/" || route.path.startsWith("/app/website"),
);
const isScrolled = ref(false);

function handleScroll() {
  isScrolled.value = window.scrollY > 72;
}

function handleEscKey(event: KeyboardEvent) {
  if (event.key === "Escape" && isMaximized.value) {
    isMaximized.value = false;
  }
}

onMounted(() => {
  window.addEventListener("scroll", handleScroll, { passive: true });
  window.addEventListener("keydown", handleEscKey);
  handleScroll();
});

onBeforeUnmount(() => {
  window.removeEventListener("scroll", handleScroll);
  window.removeEventListener("keydown", handleEscKey);
});

const parsedLocation = computed(() => {
  if (isWebsiteLanding.value) {
    return { appId: null, path: "/" };
  }
  return parseShellPath(route.path) ?? { appId: null, path: "/" };
});

const activeAppId = computed(() => parsedLocation.value.appId);
const activePath = computed(() => parsedLocation.value.path);

const isAdminZone = computed(
  () => activeAppId.value === "console" || activeAppId.value === "admin",
);
const menus = computed(() =>
  filterMenus(isAdminZone.value ? ADMIN_MENUS : WORKSPACE_MENUS, registry, () => true),
);
const shellTitle = computed(() => (isAdminZone.value ? "EAP Console" : "EAP Workspace"));

const isIframeActive = computed(() => {
  if (!activeAppId.value) return false;
  return registry.get(activeAppId.value)?.mount.kind === "iframe";
});

const activeTabKey = computed(() => {
  if (!activeAppId.value) return "";
  return isIframeActive.value
    ? `${activeAppId.value}:/`
    : `${activeAppId.value}:${activePath.value}`;
});

function selectTab(tab: OpenTab) {
  void router.push(buildShellPath(tab.appId, tab.path));
}

const {
  visibleTabs,
  ensureTab,
  closeTab,
  togglePinTab,
  closeLeftTabs,
  closeRightTabs,
  closeOtherTabs,
  closeAllTabs,
} = usePortalTabs({
  activeKey: activeTabKey,
  onSelect: selectTab,
  filterVisible: (t) => {
    const tabIsAdmin = t.appId === "console" || t.appId === "admin";
    return tabIsAdmin === isAdminZone.value;
  },
});

watch(
  () => [activeAppId.value, activePath.value] as const,
  ([appId, path]) => {
    if (!appId) return;
    const app = registry.get(appId);
    if (!app) return;
    const tabPath = app.mount.kind === "iframe" ? "/" : path;
    const tabKey = `${appId}:${tabPath}`;
    ensureTab({
      key: tabKey,
      appId,
      path: tabPath,
      title: findMenuTitle(ALL_PORTAL_MENUS, appId, tabPath) ?? app.title,
    });
  },
  { immediate: true },
);

function openMenuItem(item: MenuItem) {
  const target = resolveMenuTarget(item, registry);
  if (!target) return;
  if (target.app.mount.kind === "link") {
    window.open(target.app.mount.href, target.app.mount.target ?? "_blank", "noopener,noreferrer");
    return;
  }
  void router.push(buildShellPath(target.app.id, target.path));
}

const isMaximized = ref(false);
const isHostOffline = import.meta.env.VITE_HOST_OFFLINE === "true";
const viewRefreshKey = ref(0);
const iframeHostRef = ref<InstanceType<typeof IframeHost> | null>(null);

function refreshTab(tab: OpenTab) {
  if (tab.key !== activeTabKey.value) {
    selectTab(tab);
  }
  const app = registry.get(tab.appId);
  if (app?.mount.kind === "iframe") {
    iframeHostRef.value?.reloadFrame(tab.appId);
    return;
  }
  viewRefreshKey.value += 1;
}

function openTabInNewWindow(tab: OpenTab) {
  window.open(buildShellPath(tab.appId, tab.path), "_blank", "noopener,noreferrer");
}

function toggleTheme() {
  updatePreferences({ theme: preferences.value.theme === "dark" ? "light" : "dark" });
}

function goWebsite() {
  void router.push("/");
}

function goLogin() {
  window.location.href = "/login.html";
}

function logout() {
  localStorage.removeItem("eap:portal:user");
  window.location.href = "/login.html";
}
</script>

<template>
  <!-- 介绍门户（/）：参照 deepseek.com/en/harness 透明顶栏 + 滚动悬浮胶囊 -->
  <div v-if="isWebsiteLanding" class="website-shell">
    <header class="website-header" :class="{ 'is-scrolled': isScrolled }">
      <div class="website-header-inner">
        <div class="website-brand" @click="goWebsite">
          <svg class="brand-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="3" y="3" width="8" height="8" rx="2" fill="currentColor" opacity="0.95" />
            <rect x="13" y="3" width="8" height="8" rx="2" fill="currentColor" opacity="0.45" />
            <rect x="3" y="13" width="8" height="8" rx="2" fill="currentColor" opacity="0.45" />
            <rect x="13" y="13" width="8" height="8" rx="2" fill="currentColor" opacity="0.95" />
          </svg>
          <strong>EAP</strong>
          <span class="brand-tag">PORTAL</span>
        </div>
        <nav class="website-nav">
          <button type="button" class="ws-nav-link" @click="router.push('/app/workspace')">
            使用入口
          </button>
          <button
            type="button"
            class="ws-nav-link"
            @click="router.push('/app/workspace/prototype')"
          >
            原型搭建
          </button>
          <button type="button" class="ws-nav-link" @click="router.push('/app/console')">
            控制台
          </button>
          <button type="button" class="ws-nav-link" @click="router.push('/app/admin')">
            模块治理
          </button>
        </nav>
        <div class="website-actions">
          <button v-if="!currentUser" type="button" class="ws-pill-cta" @click="goLogin">
            登录
          </button>
          <button v-else type="button" class="ws-pill-cta" @click="router.push('/app/workspace')">
            进入工作台
          </button>
        </div>
      </div>
    </header>
    <main class="website-main">
      <p v-if="remoteLoading" id="remote-loading" class="portal-status">正在加载门户…</p>
      <p v-if="remoteLoadError" id="remote-error" class="portal-error">
        门户加载失败: {{ remoteLoadError }}
      </p>
      <router-view />
    </main>
  </div>

  <!-- 应用工作台壳（/app/*）：使用入口与管理控制台独立侧栏与标签 -->
  <AppShell v-else :title="shellTitle" flush>
    <template #brand>
      <button type="button" class="brand-home-btn" title="返回产品门户" @click="goWebsite">
        <strong>{{ shellTitle }}</strong>
      </button>
    </template>

    <template #header-context>
      <span class="header-breadcrumb">{{ isAdminZone ? "管理控制台" : "研发使用空间" }}</span>
    </template>

    <template #actions>
      <Button
        v-if="!isAdminZone"
        id="switch-to-console"
        variant="ghost"
        size="sm"
        @click="router.push('/app/console')"
      >
        管理控制台
      </Button>
      <Button
        v-else
        id="switch-to-workspace"
        variant="ghost"
        size="sm"
        @click="router.push('/app/workspace')"
      >
        使用入口
      </Button>
      <Button variant="ghost" size="sm" @click="goWebsite">门户首页</Button>
      <Badge variant="outline">{{ currentUser || "guest" }}</Badge>
      <Button id="toggle-theme" variant="outline" size="sm" @click="toggleTheme">
        主题: {{ preferences.theme }}
      </Button>
      <Button id="logout-btn" variant="ghost" size="sm" @click="logout">退出</Button>
    </template>

    <template #navigation>
      <nav class="portal-nav">
        <div v-for="group in menus" :key="group.id" class="nav-group">
          <button
            v-if="group.appId"
            :id="`nav-${group.appId}`"
            type="button"
            class="nav-item"
            :class="{ 'is-active': activeAppId === group.appId }"
            @click="openMenuItem(group)"
          >
            {{ group.title }}
          </button>
          <template v-else>
            <div class="nav-group-title">{{ group.title }}</div>
            <button
              v-for="child in group.children"
              :key="child.id"
              :id="
                `nav-${child.appId}` +
                ((child.path ?? '/') === '/' ? '' : (child.path ?? '').replaceAll('/', '-'))
              "
              type="button"
              class="nav-item"
              :class="{
                'is-active': activeAppId === child.appId && activePath === (child.path ?? '/'),
              }"
              @click="openMenuItem(child)"
            >
              {{ child.title }}
            </button>
          </template>
        </div>
      </nav>
    </template>

    <div class="portal-main-wrap" :class="{ 'is-maximized': isMaximized }">
      <PortalTabBar
        v-if="visibleTabs.length > 0"
        :tabs="visibleTabs"
        :active-key="activeTabKey"
        :maximized="isMaximized"
        @select="selectTab"
        @close="closeTab"
        @toggle-pin="togglePinTab"
        @refresh="refreshTab"
        @toggle-maximize="isMaximized = !isMaximized"
        @open-new-window="openTabInNewWindow"
        @close-left="closeLeftTabs"
        @close-right="closeRightTabs"
        @close-others="closeOtherTabs"
        @close-all="closeAllTabs"
      />

      <div class="portal-body" :class="{ 'is-padded': !isIframeActive }">
        <p v-if="remoteLoading" id="remote-loading" class="portal-status">正在加载模块…</p>
        <p v-if="remoteLoadError" id="remote-error" class="portal-error">
          模块加载失败: {{ remoteLoadError }}
        </p>
        <IframeHost
          v-show="isIframeActive"
          ref="iframeHostRef"
          :registry="registry"
          :active-app-id="activeAppId"
          :active-path="activePath"
          :maximized="isMaximized"
          :host-offline="isHostOffline"
        />
        <router-view v-if="!isIframeActive" :key="viewRefreshKey" />
      </div>
    </div>
  </AppShell>
</template>

<style scoped>
.website-shell {
  min-height: 100vh;
  background: #000;
  color: #f8fafc;
  display: flex;
  flex-direction: column;
}

.website-header {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 40;
  padding: 14px 24px;
  transition: padding 0.35s cubic-bezier(0.16, 1, 0.3, 1);
}

.website-header-inner {
  max-width: 1200px;
  margin: 0 auto;
  padding: 8px 16px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  transition:
    max-width 0.35s cubic-bezier(0.16, 1, 0.3, 1),
    background-color 0.35s ease,
    border-color 0.35s ease,
    box-shadow 0.35s ease,
    backdrop-filter 0.35s ease;
}

.website-header.is-scrolled {
  padding: 10px 24px;
}

.website-header.is-scrolled .website-header-inner {
  max-width: 780px;
  background: rgba(15, 23, 42, 0.72);
  border-color: rgba(166, 194, 255, 0.18);
  backdrop-filter: blur(16px);
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.45);
}

.website-brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 16px;
  color: #fff;
}

.brand-tag {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  padding: 2px 6px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.3);
  color: #d2e0ff;
}

.brand-svg {
  width: 20px;
  height: 20px;
  color: #a6c2ff;
}

.website-nav {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ws-nav-link {
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.72);
  font-size: 13px;
  padding: 6px 10px;
  border-radius: 999px;
  cursor: pointer;
  transition:
    color 0.18s ease,
    background-color 0.18s ease;
}

.ws-nav-link:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.08);
}

.ws-pill-ghost {
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.06);
  color: rgba(255, 255, 255, 0.85);
  font-size: 12px;
  padding: 6px 12px;
  border-radius: 999px;
  cursor: pointer;
  transition: background-color 0.18s ease;
}

.ws-pill-ghost:hover {
  background: rgba(255, 255, 255, 0.14);
}

.ws-pill-cta {
  border: 0;
  background: #fff;
  color: #090d16;
  font-size: 12px;
  font-weight: 600;
  padding: 6px 14px;
  border-radius: 999px;
  cursor: pointer;
  transition:
    transform 0.18s ease,
    background-color 0.18s ease;
}

.ws-pill-cta:hover {
  background: #e2e8f0;
  transform: translateY(-1px);
}

.website-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.website-main {
  flex: 1;
}

.brand-home-btn {
  border: 0;
  background: transparent;
  color: var(--eap-text);
  font-size: 16px;
  cursor: pointer;
  padding: 4px 6px;
}

.header-breadcrumb {
  font-size: 13px;
  color: var(--eap-muted);
}

.portal-main-wrap {
  display: flex;
  flex-direction: column;
  min-height: 100%;
}

.portal-main-wrap {
  display: flex;
  flex-direction: column;
  min-height: 100%;
}

.portal-main-wrap.is-maximized {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: var(--eap-bg);
  overflow: auto;
}

.portal-nav {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 8px 4px;
}

.nav-group-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--eap-muted);
  padding: 4px 10px;
  text-transform: uppercase;
}

.nav-item {
  width: 100%;
  text-align: left;
  padding: 8px 12px;
  border: 0;
  border-radius: var(--eap-control-radius);
  background: transparent;
  color: var(--eap-text);
  font-size: 14px;
  cursor: pointer;
}

.nav-item:hover {
  background: var(--eap-action-hover);
}

.nav-item.is-active {
  background: var(--eap-accent-soft);
  color: var(--eap-accent);
  font-weight: 600;
}

.portal-body {
  flex: 1;
  min-height: 0;
}

.portal-body.is-padded {
  padding: 12px 16px;
}

.portal-status {
  padding: 12px 16px;
  color: var(--eap-muted);
}

.portal-error {
  padding: 12px 16px;
  color: var(--eap-danger);
}
</style>
