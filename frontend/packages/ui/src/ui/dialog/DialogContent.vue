<script setup lang="ts">
import type { DialogContentEmits, DialogContentProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import {
  DialogClose,
  DialogContent,
  DialogOverlay,
  DialogPortal,
  useForwardPropsEmits,
} from "reka-ui";
import { cn } from "../../lib/utils";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<
    DialogContentProps & { class?: HTMLAttributes["class"]; showCloseButton?: boolean }
  >(),
  { showCloseButton: true },
);
const emits = defineEmits<DialogContentEmits>();
const delegated = computed(() => {
  const { class: _class, showCloseButton: _showCloseButton, ...rest } = props;
  return rest;
});
const forwarded = useForwardPropsEmits(delegated, emits);
</script>

<template>
  <DialogPortal>
    <DialogOverlay class="eap-dialog-overlay" />
    <DialogContent v-bind="forwarded" :class="cn('eap-dialog-content', props.class)">
      <slot />
      <DialogClose v-if="props.showCloseButton" class="eap-dialog-close" aria-label="关闭">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg>
      </DialogClose>
    </DialogContent>
  </DialogPortal>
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
.eap-dialog-close {
  position: absolute;
  top: 12px;
  right: 12px;
  display: inline-grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  color: var(--eap-muted);
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: 6px;

  svg {
    width: 15px;
    height: 15px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 1.8;
    stroke-linecap: round;
  }
  &:hover {
    color: var(--eap-text);
    background: var(--eap-bg);
  }
}
</style>
