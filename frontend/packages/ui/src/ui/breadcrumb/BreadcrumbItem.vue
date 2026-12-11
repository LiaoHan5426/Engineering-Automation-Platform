<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <li :class="cn('ui-breadcrumb-item', props.class)"><slot /></li>
</template>

<style scoped lang="scss">
.ui-breadcrumb-item {
  display: inline-flex;
  gap: 6px;
  align-items: center;
}
</style>
