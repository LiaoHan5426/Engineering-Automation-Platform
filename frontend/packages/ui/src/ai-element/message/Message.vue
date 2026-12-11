<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    from?: "user" | "assistant" | "system";
    class?: HTMLAttributes["class"];
  }>(),
  {
    from: "assistant",
  },
);
</script>

<template>
  <article :class="cn('ai-message', `from-${from}`, props.class)" :data-role="from">
    <slot />
  </article>
</template>

<style scoped lang="scss">
@layer components {
  .ai-message {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  .ai-message.from-user {
    align-items: flex-end;
  }

  .ai-message.from-assistant {
    align-items: flex-start;
  }
}
</style>
