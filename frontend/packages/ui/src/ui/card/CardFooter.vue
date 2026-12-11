<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <footer :class="cn('ui-card-footer', props.class)"><slot /></footer>
</template>

<style scoped lang="scss">
.ui-card-footer {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 0 16px 16px;
}
</style>
