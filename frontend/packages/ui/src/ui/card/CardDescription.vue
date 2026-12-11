<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <p :class="cn('ui-card-description', props.class)"><slot /></p>
</template>

<style scoped lang="scss">
.ui-card-description {
  margin: 0;
  font-size: 13px;
  color: var(--eap-muted);
}
</style>
