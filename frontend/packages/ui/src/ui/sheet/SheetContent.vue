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
import { sheetVariants } from "./variants";
import type { SheetVariants } from "./variants";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<
    DialogContentProps & {
      class?: HTMLAttributes["class"];
      side?: SheetVariants["side"];
      showCloseButton?: boolean;
    }
  >(),
  { side: "right", showCloseButton: true },
);
const emits = defineEmits<DialogContentEmits>();
const delegated = computed(() => {
  const { class: _class, side: _side, showCloseButton: _show, ...rest } = props;
  return rest;
});
const forwarded = useForwardPropsEmits(delegated, emits);
</script>

<template>
  <DialogPortal>
    <DialogOverlay class="eap-sheet-overlay" />
    <DialogContent v-bind="forwarded" :class="cn(sheetVariants({ side: props.side }), props.class)">
      <slot />
      <DialogClose v-if="props.showCloseButton" class="eap-sheet-close" aria-label="关闭">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg>
      </DialogClose>
    </DialogContent>
  </DialogPortal>
</template>

<style lang="scss">
.eap-sheet-content {
  position: fixed;
  z-index: 51;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px;
  overflow: auto;
  color: var(--eap-text);
  background: var(--eap-surface);
  border: 1px solid var(--eap-border);
  box-shadow: var(--eap-shadow-lg);
}
.eap-sheet-right {
  top: 0;
  right: 0;
  width: min(400px, calc(100vw - 32px));
  height: 100dvh;
}
.eap-sheet-left {
  top: 0;
  left: 0;
  width: min(400px, calc(100vw - 32px));
  height: 100dvh;
}
.eap-sheet-top {
  top: 0;
  right: 0;
  left: 0;
  max-height: 60dvh;
}
.eap-sheet-bottom {
  right: 0;
  bottom: 0;
  left: 0;
  max-height: 60dvh;
}
.eap-sheet-overlay {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: var(--eap-overlay);
}
.eap-sheet-close {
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
