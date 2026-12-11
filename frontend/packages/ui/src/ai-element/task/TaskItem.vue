<script setup lang="ts">
defineProps<{ label?: string }>();
</script>

<template>
  <div class="ai-task-item">
    <slot>{{ label }}</slot>
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-task-item {
    font-size: 12px;
    color: var(--eap-muted);
  }
}
</style>
