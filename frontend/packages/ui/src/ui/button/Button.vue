<script setup lang="ts">
import type { PrimitiveProps } from "reka-ui";
import type { Component, HTMLAttributes } from "vue";
import { computed, inject, useAttrs, useSlots } from "vue";
import { Primitive } from "reka-ui";
import { hasReadableSlotText, resolveInteractiveAria } from "../../lib/aria";
import type { AriaProps } from "../../lib/aria";
import { cn } from "../../lib/utils";
import Icon from "../icon/Icon.vue";
import { BUTTON_GROUP_INJECTION_KEY, buttonVariants } from "./variants";
import type { ButtonVariants } from "./variants";

export interface ButtonProps extends PrimitiveProps {
  variant?: ButtonVariants["variant"];
  size?: ButtonVariants["size"];
  class?: HTMLAttributes["class"];
  disabled?: boolean;
  loading?: boolean;
  pressed?: boolean;
  expanded?: boolean;
  icon?: Component | string;
  type?: "button" | "submit" | "reset";
}

const props = withDefaults(defineProps<ButtonProps & /* @vue-ignore */ AriaProps>(), {
  as: "button",
  variant: undefined,
  size: undefined,
  disabled: false,
  loading: false,
  pressed: undefined,
  expanded: undefined,
  icon: undefined,
  type: "button",
});
const emit = defineEmits<{ click: [event: MouseEvent] }>();
const attrs = useAttrs();
const slots = useSlots();
const buttonGroup = inject(BUTTON_GROUP_INJECTION_KEY, null);

const isNativeButton = computed(() => !props.asChild && props.as === "button");
const isUnavailable = computed(() => props.disabled || props.loading);
const resolvedVariant = computed<NonNullable<ButtonVariants["variant"]>>(
  () => props.variant ?? buttonGroup?.variant.value ?? "default",
);
const resolvedSize = computed<NonNullable<ButtonVariants["size"]>>(
  () =>
    props.size ?? buttonGroup?.size.value ?? (props.icon && !slots.default ? "icon" : "default"),
);
function getAriaAttrs() {
  return resolveInteractiveAria(
    {
      disabled: props.disabled,
      loading: props.loading,
      nativeDisabled: isNativeButton.value,
      pressed: props.pressed,
      expanded: props.expanded,
      hasReadableText: hasReadableSlotText(slots.default?.()),
    },
    attrs,
  );
}

function onClick(event: MouseEvent) {
  if (isUnavailable.value) {
    event.preventDefault();
    return;
  }
  emit("click", event);
}
</script>

<template>
  <Primitive
    :as="props.as"
    :as-child="props.asChild"
    :type="isNativeButton ? props.type : undefined"
    :disabled="isNativeButton ? isUnavailable : undefined"
    v-bind="getAriaAttrs()"
    :data-variant="resolvedVariant"
    :data-size="resolvedSize"
    :data-state="props.pressed === undefined ? undefined : props.pressed ? 'on' : 'off'"
    :class="cn(buttonVariants({ variant: resolvedVariant, size: resolvedSize }), props.class)"
    @click="onClick"
  >
    <Icon v-if="props.icon" :icon="props.icon" />
    <slot />
  </Primitive>
</template>

<style scoped lang="scss">
@use "./button";
</style>
