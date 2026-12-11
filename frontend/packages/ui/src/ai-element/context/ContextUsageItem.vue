<script setup lang="ts">
defineProps<{
  label: string;
  value: string;
  active?: boolean;
}>();
</script>

<template>
  <div class="ai-ctx-row">
    <dt>{{ label }}</dt>
    <dd :class="{ active }">{{ value }}</dd>
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-ctx-row {
    display: flex;
    gap: 8px;
    justify-content: space-between;
  }

  .ai-ctx-row dt {
    color: var(--eap-muted);
  }

  .ai-ctx-row dd {
    margin: 0;
    font-weight: 500;
  }

  .ai-ctx-row dd.active {
    color: var(--eap-accent);
  }
}
</style>
