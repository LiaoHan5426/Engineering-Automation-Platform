<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import Button from "../../ui/button/Button.vue";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    loading?: boolean;
    ariaLabel?: string;
    class?: HTMLAttributes["class"];
  }>(),
  {
    disabled: false,
    loading: false,
    ariaLabel: "发送",
  },
);
</script>

<template>
  <Button
    type="submit"
    :disabled="disabled"
    :loading="loading"
    :aria-label="ariaLabel"
    :class="cn('ai-prompt-submit', props.class)"
  >
    <slot>发送</slot>
  </Button>
</template>

<style scoped lang="scss">
@layer components {
  .ai-prompt-submit {
    padding: 6px 14px;
    font-size: 12.5px;
    border-radius: 8px;
  }
}
</style>
