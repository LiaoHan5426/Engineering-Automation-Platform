<script setup lang="ts">
withDefaults(
  defineProps<{
    completed?: boolean;
  }>(),
  {
    completed: false,
  },
);
</script>

<template>
  <div class="ai-queue-item" :class="{ completed }">
    <span class="ai-queue-dot" aria-hidden="true">{{ completed ? "✓" : "○" }}</span>
    <span class="ai-queue-text"><slot /></span>
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-queue-item {
    display: flex;
    gap: 8px;
    align-items: center;
    font-size: 12.5px;
    color: var(--eap-text);
  }

  .ai-queue-item.completed {
    color: var(--eap-muted);

    .ai-queue-text {
      text-decoration: line-through;
    }
  }

  .ai-queue-dot {
    font-size: 11px;
    color: var(--eap-accent);
  }
}
</style>
