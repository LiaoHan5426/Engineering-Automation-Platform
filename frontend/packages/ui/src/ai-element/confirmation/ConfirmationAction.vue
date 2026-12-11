<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import Button from "../../ui/button/Button.vue";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    variant?: "default" | "outline" | "destructive";
    disabled?: boolean;
    class?: HTMLAttributes["class"];
  }>(),
  {
    variant: "default",
    disabled: false,
  },
);

const emit = defineEmits<{ click: [e: MouseEvent] }>();
</script>

<template>
  <Button
    :disabled="disabled"
    :class="cn('ai-confirmation-action', `variant-${variant}`, props.class)"
    @click="emit('click', $event)"
  >
    <slot />
  </Button>
</template>

<style scoped lang="scss">
@layer components {
  .ai-confirmation-action {
    padding: 6px 12px;
    font-size: 12.5px;
  }

  .ai-confirmation-action.variant-outline {
    color: var(--eap-text);
    background: transparent;
    border-color: var(--eap-border);
  }

  .ai-confirmation-action.variant-destructive {
    color: var(--eap-on-accent);
    background: var(--eap-danger);
    border-color: var(--eap-danger);
  }
}
</style>
