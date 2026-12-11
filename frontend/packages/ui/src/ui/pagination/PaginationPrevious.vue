<script setup lang="ts">
import type { PaginationPrevProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { PaginationPrev } from "reka-ui";
import { cn } from "../../lib/utils";
import { buttonVariants } from "../button/variants";

const props = defineProps<PaginationPrevProps & { class?: HTMLAttributes["class"] }>();
</script>

<template>
  <PaginationPrev
    v-bind="props"
    :class="cn(buttonVariants({ variant: 'ghost', size: 'default' }), props.class)"
    aria-label="上一页"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
    <span class="ui-pagination-nav-label">上一页</span>
  </PaginationPrev>
</template>

<style scoped lang="scss">
@use "../button/button";

svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentcolor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
