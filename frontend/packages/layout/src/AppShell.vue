<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from "vue";
import type { Component } from "vue";
import { Button, Icon, Menu, NavDrawer } from "@eap/ui";
import Layout from "./components/layout.vue";
withDefaults(defineProps<{ title: string; flush?: boolean; brandIcon?: Component | string }>(), {
  brandIcon: "eap:brand",
});
const mobile = ref(false);
const expanded = ref(false);
const trigger = ref<InstanceType<typeof Button>>();
function closeNavigation() {
  expanded.value = false;
  trigger.value?.$el.focus();
}
function onDrawerOpenChange(value: unknown) {
  // Backdrop/Esc dismissal bypasses our buttons; restore focus to the trigger.
  if (!value) trigger.value?.$el.focus();
}
function openNavigation() {
  expanded.value = true;
}
function selectNavigation(event: MouseEvent) {
  if (event.target instanceof Element && event.target.closest("button:not(:disabled), a[href]")) {
    closeNavigation();
  }
}
function resizeNavigation() {
  const narrow = window.innerWidth <= 760;
  if (!narrow && expanded.value) closeNavigation();
  mobile.value = narrow;
}
onMounted(() => {
  resizeNavigation();
  window.addEventListener("resize", resizeNavigation);
});
onBeforeUnmount(() => {
  window.removeEventListener("resize", resizeNavigation);
  expanded.value = false;
});
</script>
<template>
  <Layout
    viewport
    class="shell"
    :class="{ 'shell-with-navigation': $slots.navigation && !mobile }"
    header-class="shell-header"
    sidebar-class="shell-navigation"
    content-class="shell-main"
    content-tag="main"
  >
    <template #header>
      <Button
        v-if="$slots.navigation && mobile"
        ref="trigger"
        type="button"
        class="shell-menu shell-menu-trigger"
        aria-label="打开导航"
        :aria-expanded="expanded"
        @click="openNavigation"
      >
        <Icon :icon="Menu" />
      </Button>
      <slot name="brand"
        ><div class="shell-brand">
          <span class="shell-brand-mark" aria-hidden="true"><Icon :icon="brandIcon" /></span>
          <h1 class="shell-title">{{ title }}</h1>
        </div></slot
      >
      <div
        v-if="(!mobile || !$slots.navigation) && $slots['header-context']"
        class="shell-header-context"
      >
        <slot name="header-context" />
      </div>
      <div class="shell-actions"><slot name="actions" /></div>
    </template>
    <template v-if="$slots.navigation && !mobile" #sidebar>
      <slot name="navigation" />
    </template>
    <template #overlay>
      <NavDrawer
        v-if="$slots.navigation && mobile"
        v-model:open="expanded"
        title="主导航"
        content-class="shell-drawer"
        @update:open="onDrawerOpenChange"
      >
        <Button type="button" class="shell-menu" autofocus @click="closeNavigation"
          >关闭导航</Button
        >
        <div v-if="$slots['header-context']" class="shell-drawer-context">
          <slot name="header-context" />
        </div>
        <div @click="selectNavigation"><slot name="navigation" /></div>
      </NavDrawer>
    </template>
    <div v-if="$slots.context" class="shell-context"><slot name="context" /></div>
    <div v-if="$slots.notices" class="shell-notices"><slot name="notices" /></div>
    <div class="shell-content" data-page-scrollport :class="{ 'shell-content-flush': flush }">
      <slot />
    </div>
    <footer v-if="$slots.footer" class="shell-footer"><slot name="footer" /></footer>
  </Layout>
</template>
<style scoped lang="scss">
@use "@eap/theme/scss" as theme;
@layer components {
  .shell {
    --layout-header: var(--eap-header-height, 52px);
    min-width: 0;
    color: var(--eap-text);
    background: var(--eap-bg);
  }
  .shell-with-navigation {
    --layout-sidebar: var(--eap-navigation-width, 208px);
  }
  :deep(.shell-header) {
    position: fixed;
    inset: 0 0 auto;
    z-index: 20;
    display: flex;
    gap: 18px;
    align-items: center;
    justify-content: flex-start;
    height: var(--eap-header-height, 52px);
    padding: 0 20px;
    background: var(--eap-surface);
    border-bottom: 1px solid var(--eap-border);
  }
  .shell-menu {
    flex-shrink: 0;
    padding: 8px 12px;
    font: inherit;
    color: var(--eap-text);
    cursor: pointer;
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: var(--eap-control-radius, 6px);
  }
  .shell-menu-trigger {
    display: inline-grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    background: transparent;
    border-color: transparent;
  }
  .shell-menu-trigger :deep(svg) {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 1.7;
    stroke-linecap: round;
  }
  .shell-drawer-context {
    min-width: 0;
    margin-bottom: 16px;
  }
  .shell-drawer {
    inset: 0 auto 0 0;
    width: min(320px, 90vw);
    height: 100dvh;
    max-height: 100dvh;
    padding: 16px;
    margin: 0;
    overflow-y: auto;
    color: var(--eap-text);
    background: var(--eap-surface);
    border: 0;
  }
  .shell-drawer .shell-menu {
    margin-bottom: 16px;
  }
  .shell-brand {
    display: flex;
    flex-shrink: 0;
    gap: 10px;
    align-items: center;
    min-width: 226px;
  }
  .shell-brand-mark {
    display: grid;
    flex-shrink: 0;
    place-items: center;
    width: 26px;
    height: 26px;
    color: var(--eap-surface);
    background: var(--eap-text);
    border-radius: 7px;
  }
  .shell-brand-mark :deep(svg) {
    width: 19px;
    height: 19px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .shell-header-context {
    display: flex;
    flex: 1 1 auto;
    gap: 12px;
    align-items: center;
    min-width: 0;
    overflow: hidden;
  }
  .shell-title {
    margin: 0;
    font-size: 16px;
    font-weight: 650;
    @include theme.text-ellipsis;
  }
  .shell-actions {
    display: flex;
    flex-shrink: 0;
    gap: 8px;
    align-items: center;
    margin-inline-start: auto;
  }
  :deep(.shell-navigation) {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 20px 12px 12px;
    overflow-y: auto;
    background: var(--eap-surface);
    border-right: 1px solid var(--eap-border);
  }
  :deep(.shell-main) {
    display: flex;
    flex-direction: column;
    min-width: 0;
    height: 100%;
    min-height: 0;
    overflow: hidden;
  }
  .shell-context {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    min-height: 42px;
    padding: 0 28px;
    background: var(--eap-surface);
    border-bottom: 1px solid var(--eap-border);
  }
  .shell-notices {
    box-sizing: border-box;
    flex-shrink: 0;
    min-width: 0;
    max-height: min(160px, 30dvh);
    padding: 0 24px;
    overflow-y: auto;
    overscroll-behavior-y: contain;
    overflow-wrap: anywhere;
  }
  .shell-content {
    flex: 1;
    min-width: 0;
    min-height: 0;
    padding: 28px max(28px, calc((100% - 1700px) / 2 + 28px));
    overflow: auto;
    scrollbar-gutter: stable;
    overscroll-behavior-y: contain;
  }
  .shell-content.shell-content-flush {
    display: grid;
    grid-template-rows: minmax(0, 1fr);
    padding: 0;
    overflow: hidden;

    /* Never scrolls, so no gutter to stabilize: a stable gutter here was a
       permanent blank strip right of the workbench's details sidebar. */
    scrollbar-gutter: auto;
  }
  .shell-footer {
    flex-shrink: 0;
    padding: 12px 24px;
    border-top: 1px solid var(--eap-border);
  }
  @media (width <= 1350px) {
    .shell-content {
      padding: 24px;
    }
  }
  @media (width <= 1000px) {
    .shell-with-navigation {
      --layout-sidebar: min(var(--eap-navigation-width, 180px), 180px);
    }
  }
  @media (height <= 850px) {
    :deep(.shell-navigation) {
      padding-top: 10px;
    }
  }
  @media (width <= 760px) {
    .shell {
      --layout-sidebar: 0px;
    }
    .shell-brand {
      min-width: 0;
    }
    .shell-title {
      font-size: 13px;
    }
    :deep(.shell-header) {
      gap: 8px;
      padding-inline: 10px;
    }
    .shell-context {
      box-sizing: border-box;
      min-height: 42px;
      padding: 0 16px;
      font-size: 10px;
    }
    .shell-content {
      padding: 20px 16px;
    }
    .shell-footer {
      padding: 12px;
    }
  }
}
</style>
