<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: HTMLAttributes["class"] }>();
</script>

<template>
  <span
    role="link"
    aria-disabled="true"
    aria-current="page"
    :class="cn('ui-breadcrumb-page', props.class)"
  >
    <slot />
  </span>
</template>

<style scoped lang="scss">
.ui-breadcrumb-page {
  font-weight: 500;
  color: var(--eap-text);
}
</style>
