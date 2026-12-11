<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <footer :class="cn('ui-sheet-footer', props.class)"><slot /></footer>
</template>

<style scoped lang="scss">
.ui-sheet-footer {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
  margin-top: auto;
}
</style>
