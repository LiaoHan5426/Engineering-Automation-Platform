<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";
import LoadingOverlay from "./LoadingOverlay.vue";

const props = withDefaults(
  defineProps<{
    loading?: boolean;
    text?: string;
    background?: string;
    fullscreen?: boolean;
    customClass?: string;
    class?: HTMLAttributes["class"];
  }>(),
  {
    loading: false,
    fullscreen: false,
  },
);
</script>

<template>
  <div :class="cn('ui-loading-wrapper', props.class)">
    <slot />
    <LoadingOverlay
      :visible="props.loading"
      :text="props.text"
      :background="props.background"
      :fullscreen="props.fullscreen"
      :custom-class="props.customClass"
    />
  </div>
</template>

<style scoped lang="scss">
.ui-loading-wrapper {
  position: relative;
}
</style>
