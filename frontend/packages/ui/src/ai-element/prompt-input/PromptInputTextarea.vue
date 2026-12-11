<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    placeholder?: string;
    disabled?: boolean;
    rows?: number;
    ariaLabel?: string;
    class?: HTMLAttributes["class"];
  }>(),
  {
    placeholder: "输入任务要求…",
    disabled: false,
    rows: 2,
    ariaLabel: "任务要求",
  },
);

const model = defineModel<string>({ default: "" });
const emit = defineEmits<{ submit: [] }>();

function onKeydown(e: KeyboardEvent) {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    emit("submit");
  }
}
</script>

<template>
  <textarea
    v-model="model"
    :rows="rows"
    :placeholder="placeholder"
    :disabled="disabled"
    :aria-label="ariaLabel"
    :class="cn('ai-prompt-textarea', props.class)"
    @keydown="onKeydown"
  />
</template>

<style scoped lang="scss">
@layer components {
  .ai-prompt-textarea {
    width: 100%;
    min-height: 44px;
    max-height: 180px;
    padding: 4px;
    font: inherit;
    font-size: 13.5px;
    line-height: 1.5;
    color: var(--eap-text);
    resize: vertical;
    outline: none;
    background: transparent;
    border: 0;
  }

  .ai-prompt-textarea:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
}
</style>
