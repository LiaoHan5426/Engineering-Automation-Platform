<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { computed, useAttrs } from "vue";
import { resolveFormControlAria } from "../../lib/aria";
import type { AriaProps } from "../../lib/aria";
import { cn } from "../../lib/utils";

const props = defineProps<
  {
    class?: HTMLAttributes["class"];
    type?: string;
    disabled?: boolean;
    readonly?: boolean;
    required?: boolean;
    invalid?: boolean;
    describedBy?: string;
    placeholder?: string;
    id?: string;
  } & /* @vue-ignore */ AriaProps
>();
const model = defineModel<string | number>({ default: "" });
const attrs = useAttrs();
const ariaAttrs = computed(() =>
  resolveFormControlAria(
    {
      invalid: props.invalid,
      required: props.required,
      readonly: props.readonly,
      describedBy: props.describedBy,
    },
    attrs,
  ),
);
</script>

<template>
  <input
    :id="props.id"
    v-model="model"
    :type="props.type ?? 'text'"
    :disabled="props.disabled"
    :readonly="props.readonly"
    :required="props.required"
    :placeholder="props.placeholder"
    v-bind="ariaAttrs"
    :class="cn('ui-input', props.class)"
  />
</template>

<style scoped lang="scss">
@use "@eap/theme/scss" as theme;

.ui-input {
  width: 100%;
  min-height: 36px;
  padding: 8px 10px;
  font: inherit;
  font-size: 13px;
  color: var(--eap-text);
  background: var(--eap-surface);
  border: 1px solid var(--eap-border);
  border-radius: var(--eap-control-radius);
  @include theme.focus-ring(2px);

  &::placeholder {
    color: var(--eap-muted);
  }
  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
  &[aria-invalid="true"] {
    border-color: var(--eap-danger);
    &:focus-visible {
      outline-color: var(--eap-danger);
    }
  }
}
</style>
