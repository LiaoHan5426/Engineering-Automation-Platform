<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"]; ariaLabel?: string }>();
</script>

<template>
  <nav :aria-label="props.ariaLabel ?? 'breadcrumb'" :class="cn('ui-breadcrumb', props.class)">
    <slot />
  </nav>
</template>

<style scoped lang="scss">
.ui-breadcrumb {
  display: flex;
  align-items: center;
}
</style>
