<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <section :class="cn('ui-card', props.class)"><slot /></section>
</template>

<style scoped lang="scss">
.ui-card {
  color: var(--eap-text);
  background: var(--eap-surface);
  border: 1px solid var(--eap-border);
  border-radius: var(--eap-radius);
  box-shadow: var(--eap-shadow-sm);
}
</style>
