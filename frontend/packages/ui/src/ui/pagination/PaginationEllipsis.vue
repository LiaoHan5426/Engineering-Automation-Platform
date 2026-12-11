<script setup lang="ts">
import type { PaginationEllipsisProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { PaginationEllipsis } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<PaginationEllipsisProps & { class?: HTMLAttributes["class"] }>();
</script>

<template>
  <PaginationEllipsis v-bind="props" :class="cn('ui-pagination-ellipsis', props.class)">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </svg>
  </PaginationEllipsis>
</template>

<style scoped lang="scss">
.ui-pagination-ellipsis {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;

  svg {
    width: 16px;
    height: 16px;
    fill: currentcolor;
  }
}
</style>
