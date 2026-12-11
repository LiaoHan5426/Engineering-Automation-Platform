<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <header :class="cn('ui-dialog-header', props.class)"><slot /></header>
</template>

<style scoped lang="scss">
.ui-dialog-header {
  display: grid;
  gap: 6px;
  padding-right: 28px;
}
</style>
