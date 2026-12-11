<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <header :class="cn('ui-sheet-header', props.class)"><slot /></header>
</template>

<style scoped lang="scss">
.ui-sheet-header {
  display: grid;
  gap: 6px;
  padding-right: 28px;
}
</style>
