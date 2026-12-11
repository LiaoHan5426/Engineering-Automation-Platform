<script setup lang="ts">
import Button from "../../ui/button/Button.vue";

withDefaults(
  defineProps<{
    label?: string;
    actionLabel?: string;
  }>(),
  {
    label: "检查点",
    actionLabel: "回退到此检查点",
  },
);
const emit = defineEmits<{ restore: [] }>();
</script>

<template>
  <div class="ai-checkpoint">
    <span class="ai-cp-line" />
    <span class="ai-cp-label">{{ label }}</span>
    <Button class="ai-cp-btn" @click="emit('restore')">{{ actionLabel }}</Button>
    <span class="ai-cp-line" />
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-checkpoint {
    display: flex;
    gap: 8px;
    align-items: center;
    font-size: 11.5px;
    color: var(--eap-muted);
  }

  .ai-cp-line {
    flex: 1;
    height: 1px;
    background: var(--eap-border);
  }

  .ai-cp-btn {
    padding: 2px 8px;
    font-size: 11px;
    color: var(--eap-text);
    background: var(--eap-surface);
    border-color: var(--eap-border);
  }
}
</style>
