<script setup lang="ts">
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: string }>();
</script>

<template>
  <div :class="cn('ui-alert-description', props.class)"><slot /></div>
</template>

<style scoped lang="scss">
.ui-alert-description {
  font-size: 13px;
  color: var(--eap-muted);
  overflow-wrap: anywhere;
}
</style>
