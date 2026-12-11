<script setup lang="ts">
defineProps<{ label?: string; tag?: string }>();
</script>
<template>
  <component :is="tag ?? 'aside'" class="layout-extra" :aria-label="label">
    <slot />
  </component>
</template>
<style scoped lang="scss">
@layer components {
  .layout-extra {
    grid-row: 2;
    grid-column: 3;
    min-width: 0;
    min-height: 0;
  }
}
</style>
