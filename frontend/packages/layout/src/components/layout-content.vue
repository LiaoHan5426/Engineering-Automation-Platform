<script setup lang="ts">
defineProps<{ label?: string; tag?: string }>();
</script>
<template>
  <component :is="tag ?? 'div'" class="layout-content" :aria-label="label">
    <slot />
  </component>
</template>
<style scoped lang="scss">
@layer components {
  .layout-content {
    display: flex;
    flex-direction: column;
    grid-row: 2;
    grid-column: 2;
    min-width: 0;
    min-height: 0;
  }
}
</style>
