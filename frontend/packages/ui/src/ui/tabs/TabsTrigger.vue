<script setup lang="ts">
import type { TabsTriggerProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed, inject } from "vue";
import { TabsTrigger } from "reka-ui";
import { cn } from "../../lib/utils";
import { TABS_VARIANT_KEY } from "./context";

const props = defineProps<TabsTriggerProps & { class?: HTMLAttributes["class"] }>();
const variant = inject(
  TABS_VARIANT_KEY,
  computed(() => "line" as const),
);
const delegated = computed(() => {
  const { class: _class, ...rest } = props;
  return rest;
});
</script>

<template>
  <TabsTrigger
    v-bind="delegated"
    :data-variant="variant"
    :class="cn('ui-tabs-trigger', props.class)"
  >
    <slot />
  </TabsTrigger>
</template>

<style scoped lang="scss">
@use "@eap/theme/scss" as theme;

.ui-tabs-trigger {
  position: relative;
  display: inline-flex;
  gap: 6px;
  align-items: center;
  justify-content: center;
  padding: 8px 14px;
  margin-bottom: -1px;
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  color: var(--eap-muted);
  white-space: nowrap;
  cursor: pointer;
  background: transparent;
  border: 0;
  border-bottom: 2px solid transparent;
  border-radius: var(--eap-control-radius) var(--eap-control-radius) 0 0;
  transition:
    color 0.15s ease,
    border-color 0.15s ease,
    background-color 0.15s ease;
  @include theme.focus-ring(2px);

  &:hover:not(:disabled) {
    color: var(--eap-text);
  }

  &[data-state="active"] {
    font-weight: 600;
    color: var(--eap-accent);
    border-bottom-color: var(--eap-accent);
  }

  &[data-variant="card"] {
    padding: 8px 16px;
    border: 1px solid transparent;
    border-bottom: 1px solid transparent;
    border-radius: var(--eap-radius) var(--eap-radius) 0 0;

    &[data-state="active"] {
      color: var(--eap-text);
      background: var(--eap-surface);
      border-color: var(--eap-border);
      border-bottom-color: var(--eap-surface);
    }
  }

  &[data-variant="segmented"] {
    padding: 6px 12px;
    margin-bottom: 0;
    border: 1px solid transparent;
    border-radius: var(--eap-control-radius);

    &[data-state="active"] {
      font-weight: 500;
      color: var(--eap-text);
      background: var(--eap-surface);
      border-color: var(--eap-border);
      box-shadow: var(--eap-shadow-sm);
    }
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
}
</style>
