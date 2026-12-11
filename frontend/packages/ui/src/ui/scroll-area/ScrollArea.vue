<script setup lang="ts">
import type { ScrollAreaRootProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { ScrollAreaCorner, ScrollAreaRoot, ScrollAreaViewport } from "reka-ui";
import { cn } from "../../lib/utils";
import ScrollBar from "./ScrollBar.vue";

const props = defineProps<ScrollAreaRootProps & { class?: HTMLAttributes["class"] }>();
const delegated = computed(() => {
  const { class: _class, ...rest } = props;
  return rest;
});
</script>

<template>
  <ScrollAreaRoot v-bind="delegated" :class="cn('ui-scroll-area', props.class)">
    <ScrollAreaViewport class="ui-scroll-area-viewport">
      <slot />
    </ScrollAreaViewport>
    <ScrollBar />
    <ScrollBar orientation="horizontal" />
    <ScrollAreaCorner />
  </ScrollAreaRoot>
</template>

<style scoped lang="scss">
.ui-scroll-area {
  position: relative;
  overflow: hidden;

  :deep(.ui-scroll-area-viewport) {
    width: 100%;
    height: 100%;
    border-radius: inherit;
  }
}
</style>
