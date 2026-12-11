<script setup lang="ts">
// eslint-disable-next-line typescript/triple-slash-reference -- 让下游包解析 vue-sonner 样式模块声明
/// <reference path="./style.d.ts" />
import type { ToasterProps } from "vue-sonner";
import { Toaster as Sonner } from "vue-sonner";
import "vue-sonner/style.css";

const props = withDefaults(defineProps<ToasterProps>(), {
  position: "bottom-right",
  theme: "system",
  richColors: false,
  closeButton: true,
  duration: 4000,
});
</script>

<template>
  <Sonner
    v-bind="props"
    :toast-options="{
      ...props.toastOptions,
      classes: {
        toast: 'eap-sonner-toast',
        title: 'eap-sonner-title',
        description: 'eap-sonner-description',
        actionButton: 'eap-sonner-action',
        cancelButton: 'eap-sonner-cancel',
        closeButton: 'eap-sonner-close',
        ...props.toastOptions?.classes,
      },
    }"
  />
</template>

<style lang="scss">
// vue-sonner renders an unpositioned <section> around its fixed-position
// toast list. Keep that host out of the parent layout flow, otherwise it
// becomes a grid/flex item in the app content area and reserves blank space.
// The fixed host forms a stacking context, so it must carry the toaster's
// top-level z-index itself or the app header (z-index 20) covers the toasts.
section:has(> [data-sonner-toaster]) {
  position: fixed;
  inset: 0 auto auto 0;
  z-index: 999999999;
  width: 0;
  height: 0;
}
[data-sonner-toaster] .eap-sonner-toast[data-sonner-toast] {
  color: var(--eap-text);
  background: var(--eap-surface);
  border: 1px solid var(--eap-border);
  box-shadow: var(--eap-shadow-md);
}
[data-sonner-toaster] .eap-sonner-toast[data-sonner-toast] .eap-sonner-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--eap-text);
}
[data-sonner-toaster] .eap-sonner-toast[data-sonner-toast] .eap-sonner-description {
  font-size: 13px;
  color: var(--eap-muted);
}
[data-sonner-toaster] .eap-sonner-toast[data-sonner-toast] .eap-sonner-action {
  color: var(--eap-on-accent);
  background: var(--eap-accent);
}
[data-sonner-toaster] .eap-sonner-toast[data-sonner-toast] .eap-sonner-cancel {
  color: var(--eap-text);
  background: var(--eap-soft, var(--eap-bg));
}
</style>
