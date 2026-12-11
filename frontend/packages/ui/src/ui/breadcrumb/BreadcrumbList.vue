<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <ol :class="cn('ui-breadcrumb-list', props.class)">
    <slot />
  </ol>
</template>

<style scoped lang="scss">
.ui-breadcrumb-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  padding: 0;
  margin: 0;
  font-size: 13px;
  color: var(--eap-muted);
  list-style: none;
}
</style>
