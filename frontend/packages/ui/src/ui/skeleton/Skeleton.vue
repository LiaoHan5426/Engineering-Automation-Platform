<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <div aria-hidden="true" :class="cn('ui-skeleton', props.class)" />
</template>

<style scoped lang="scss">
.ui-skeleton {
  min-height: 16px;
  background: var(--eap-soft, var(--eap-bg));
  border-radius: var(--eap-control-radius);
  animation: ui-skeleton-pulse 1.6s ease-in-out infinite;
}
@keyframes ui-skeleton-pulse {
  50% {
    opacity: 0.55;
  }
}
</style>
