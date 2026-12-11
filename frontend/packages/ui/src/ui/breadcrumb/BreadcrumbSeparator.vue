<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <li role="presentation" aria-hidden="true" :class="cn('ui-breadcrumb-separator', props.class)">
    <slot>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
    </slot>
  </li>
</template>

<style scoped lang="scss">
.ui-breadcrumb-separator {
  display: inline-flex;
  align-items: center;
  list-style: none;

  svg {
    width: 13px;
    height: 13px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}
</style>
