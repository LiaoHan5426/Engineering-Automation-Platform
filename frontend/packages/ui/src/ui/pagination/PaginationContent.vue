<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { PaginationList } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <PaginationList v-slot="{ items }" :class="cn('ui-pagination-content', props.class)">
    <slot :items="items" />
  </PaginationList>
</template>

<style scoped lang="scss">
.ui-pagination-content {
  display: flex;
  gap: 4px;
  align-items: center;
  padding: 0;
  margin: 0;
  list-style: none;
}
</style>
