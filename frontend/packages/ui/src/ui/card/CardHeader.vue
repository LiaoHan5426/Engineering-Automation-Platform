<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <header :class="cn('ui-card-header', props.class)"><slot /></header>
</template>

<style scoped lang="scss">
.ui-card-header {
  display: grid;
  gap: 4px;
  padding: 16px 16px 0;
}
</style>
