<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <div :class="cn('ui-card-content', props.class)"><slot /></div>
</template>

<style scoped lang="scss">
.ui-card-content {
  padding: 16px;
}
</style>
