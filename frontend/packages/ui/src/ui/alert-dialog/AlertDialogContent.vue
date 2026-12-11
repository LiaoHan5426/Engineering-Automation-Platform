<script setup lang="ts">
import type { AlertDialogContentEmits, AlertDialogContentProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import {
  AlertDialogContent,
  AlertDialogOverlay,
  AlertDialogPortal,
  useForwardPropsEmits,
} from "reka-ui";
import { cn } from "../../lib/utils";

defineOptions({ inheritAttrs: false });

const props = defineProps<AlertDialogContentProps & { class?: HTMLAttributes["class"] }>();
const emits = defineEmits<AlertDialogContentEmits>();
const delegated = computed(() => {
  const { class: _class, ...rest } = props;
  return rest;
});
const forwarded = useForwardPropsEmits(delegated, emits);
</script>

<template>
  <AlertDialogPortal>
    <AlertDialogOverlay class="eap-dialog-overlay" />
    <AlertDialogContent v-bind="forwarded" :class="cn('eap-dialog-content', props.class)">
      <slot />
    </AlertDialogContent>
  </AlertDialogPortal>
</template>

<style lang="scss">
.eap-dialog-overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: var(--eap-overlay);
}
.eap-dialog-content {
  position: fixed;
  top: 50%;
  left: 50%;
  z-index: 51;
  display: grid;
  gap: 16px;
  width: min(512px, calc(100vw - 32px));
  max-height: calc(100vh - 48px);
  padding: 20px;
  overflow: auto;
  color: var(--eap-text);
  background: var(--eap-surface);
  border: 1px solid var(--eap-border);
  border-radius: var(--eap-radius);
  box-shadow: var(--eap-shadow-lg);
  transform: translate(-50%, -50%);
}
</style>
