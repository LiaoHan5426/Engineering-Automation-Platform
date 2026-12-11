<script setup lang="ts">
import type { ScrollAreaScrollbarProps } from "reka-ui";
import { ScrollAreaScrollbar, ScrollAreaThumb } from "reka-ui";

const props = withDefaults(defineProps<ScrollAreaScrollbarProps>(), {
  orientation: "vertical",
});
</script>

<template>
  <ScrollAreaScrollbar
    v-bind="props"
    class="eap-scroll-bar"
    :class="`eap-scroll-bar-${props.orientation}`"
  >
    <ScrollAreaThumb class="eap-scroll-thumb" />
  </ScrollAreaScrollbar>
</template>

<style lang="scss">
.eap-scroll-bar {
  display: flex;
  padding: 2px;
  touch-action: none;
  user-select: none;

  &:has(> .eap-scroll-thumb[data-state="hidden"]) {
    display: none;
  }
}
.eap-scroll-bar-vertical {
  width: 10px;
  border-left: 1px solid transparent;
}
.eap-scroll-bar-horizontal {
  flex-direction: column;
  height: 10px;
  border-top: 1px solid transparent;
}
.eap-scroll-thumb {
  position: relative;
  flex: 1;
  background: var(--eap-thumb);
  border-radius: 999px;

  &[data-state="hidden"] {
    display: none;
  }
}
</style>
