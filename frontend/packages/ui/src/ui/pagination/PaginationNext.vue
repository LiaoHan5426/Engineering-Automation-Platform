<script setup lang="ts">
import type { PaginationNextProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { PaginationNext } from "reka-ui";
import { cn } from "../../lib/utils";
import { buttonVariants } from "../button/variants";

const props = defineProps<PaginationNextProps & { class?: HTMLAttributes["class"] }>();
</script>

<template>
  <PaginationNext
    v-bind="props"
    :class="cn(buttonVariants({ variant: 'ghost', size: 'default' }), props.class)"
    aria-label="下一页"
  >
    <span class="ui-pagination-nav-label">下一页</span>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
  </PaginationNext>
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
