<script setup lang="ts">
import { useSlots } from "vue";
import LayoutContent from "./layout-content.vue";
import LayoutExtra from "./layout-extra.vue";
import LayoutFooter from "./layout-footer.vue";
import LayoutHeader from "./layout-header.vue";
import LayoutSidebar from "./layout-sidebar.vue";

withDefaults(
  defineProps<{
    align?: "start" | "stretch";
    contentClass?: string;
    contentLabel?: string;
    contentTag?: string;
    extraClass?: string;
    extraLabel?: string;
    extraTag?: string;
    footerClass?: string;
    headerClass?: string;
    sidebarClass?: string;
    sidebarLabel?: string;
    sidebarTag?: string;
    viewport?: boolean;
  }>(),
  { align: "stretch", contentTag: "div", extraTag: "aside", sidebarTag: "aside" },
);
const slots = useSlots();
</script>
<template>
  <div
    class="layout"
    :class="{
      'layout-align-start': align === 'start',
      'layout-viewport': viewport,
    }"
  >
    <LayoutHeader v-if="slots.header" :class="headerClass"><slot name="header" /></LayoutHeader>
    <LayoutSidebar
      v-if="slots.sidebar"
      :class="sidebarClass"
      :label="sidebarLabel"
      :tag="sidebarTag"
    >
      <slot name="sidebar" />
    </LayoutSidebar>
    <LayoutContent :class="contentClass" :label="contentLabel" :tag="contentTag">
      <slot />
    </LayoutContent>
    <LayoutExtra v-if="slots.extra" :class="extraClass" :label="extraLabel" :tag="extraTag">
      <slot name="extra" />
    </LayoutExtra>
    <LayoutFooter v-if="slots.footer" :class="footerClass"><slot name="footer" /></LayoutFooter>
    <div v-if="slots.overlay" class="layout-overlay"><slot name="overlay" /></div>
  </div>
</template>
<style scoped lang="scss">
@layer components {
  .layout {
    position: relative;
    display: grid;
    grid-template-rows: var(--layout-header, 0) minmax(0, 1fr) var(--layout-footer, 0);
    grid-template-columns: var(--layout-sidebar, 0) minmax(0, 1fr) var(--layout-extra, 0);
    align-items: stretch;
    width: 100%;
    min-width: 0;
    height: 100%;
    min-height: 0;
  }
  .layout-viewport {
    height: 100vh;
    height: 100dvh;
  }
  .layout-align-start {
    align-items: start;
  }
  .layout-overlay {
    position: absolute;
    overflow: visible;
  }
}
</style>
