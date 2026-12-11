<script setup lang="ts">
import type { CheckboxRootEmits, CheckboxRootProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { CheckboxIndicator, CheckboxRoot, useForwardPropsEmits } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<CheckboxRootProps & { class?: HTMLAttributes["class"] }>();
const emits = defineEmits<CheckboxRootEmits>();
const forwarded = useForwardPropsEmits(props, emits);
</script>

<template>
  <CheckboxRoot v-bind="forwarded" :class="cn('ui-checkbox', props.class)">
    <CheckboxIndicator class="ui-checkbox-indicator">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
    </CheckboxIndicator>
  </CheckboxRoot>
</template>

<style scoped lang="scss">
@use "@eap/theme/scss" as theme;

.ui-checkbox {
  display: inline-grid;
  flex-shrink: 0;
  place-items: center;
  width: 18px;
  height: 18px;
  padding: 0;
  cursor: pointer;
  background: var(--eap-surface);
  border: 1px solid var(--eap-border);
  border-radius: 4px;
  @include theme.focus-ring(2px);

  &[data-state="checked"],
  &[data-state="indeterminate"] {
    background: var(--eap-accent);
    border-color: var(--eap-accent);
  }
  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
}
.ui-checkbox-indicator {
  display: grid;
  place-items: center;
  color: var(--eap-on-accent);

  svg {
    width: 13px;
    height: 13px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
}
</style>
