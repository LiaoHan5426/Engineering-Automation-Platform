<script setup lang="ts">
const emit = defineEmits<{ remove: [] }>();
</script>

<template>
  <button type="button" class="ai-att-remove" aria-label="移除附件" @click="emit('remove')">
    ×
  </button>
</template>

<style scoped lang="scss">
@layer components {
  .ai-att-remove {
    padding: 0 3px;
    font-size: 14px;
    line-height: 1;
    color: var(--eap-muted);
    cursor: pointer;
    background: transparent;
    border: 0;
  }

  .ai-att-remove:hover {
    color: var(--eap-danger);
  }
}
</style>
