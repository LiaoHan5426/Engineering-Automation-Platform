<script setup lang="ts">
import { provide, toRef } from "vue";
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";
import { confirmationKey } from "./context";
import type { ConfirmationState, ToolApproval } from "./context";

const props = withDefaults(
  defineProps<{
    approval?: ToolApproval;
    state?: ConfirmationState;
    class?: HTMLAttributes["class"];
  }>(),
  {
    approval: undefined,
    state: "approval-requested",
  },
);

provide(confirmationKey, {
  approval: toRef(props, "approval"),
  state: toRef(props, "state"),
});
</script>

<template>
  <article :class="cn('ai-confirmation-root', props.class)" role="alert">
    <slot />
  </article>
</template>

<style scoped lang="scss">
@layer components {
  .ai-confirmation-root {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 14px;
    font-size: 13px;
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: var(--eap-radius, 8px);
  }
}
</style>
