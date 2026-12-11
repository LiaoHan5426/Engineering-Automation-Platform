<script setup lang="ts">
defineProps<{
  name: string;
  size?: string;
}>();
</script>

<template>
  <span class="ai-att-info">
    <strong>{{ name }}</strong>
    <small v-if="size">{{ size }}</small>
  </span>
</template>

<style scoped lang="scss">
@layer components {
  .ai-att-info {
    display: inline-flex;
    gap: 4px;
    align-items: baseline;
  }

  .ai-att-info strong {
    font-weight: 500;
  }

  .ai-att-info small {
    font-size: 10.5px;
    color: var(--eap-muted);
  }
}
</style>
