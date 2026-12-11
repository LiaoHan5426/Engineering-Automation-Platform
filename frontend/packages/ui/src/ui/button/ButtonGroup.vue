<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { computed, provide, useAttrs } from "vue";
import type { AriaProps } from "../../lib/aria";
import { cn } from "../../lib/utils";
import { BUTTON_GROUP_INJECTION_KEY } from "./variants";
import type { ButtonVariants } from "./variants";

export interface ButtonGroupProps {
  class?: HTMLAttributes["class"];
  orientation?: "horizontal" | "vertical";
  variant?: ButtonVariants["variant"];
  size?: ButtonVariants["size"];
  /** Accessible group label; maps to `aria-label` when not explicitly passed. */
  label?: string;
}

const props = withDefaults(defineProps<ButtonGroupProps & /* @vue-ignore */ AriaProps>(), {
  orientation: "horizontal",
  variant: undefined,
  size: undefined,
  label: undefined,
});

const attrs = useAttrs();

provide(BUTTON_GROUP_INJECTION_KEY, {
  variant: computed(() => props.variant),
  size: computed(() => props.size),
});

const groupAriaAttrs = computed(() => ({
  role: (attrs.role as string | undefined) ?? "group",
  "aria-label": (attrs["aria-label"] as string | undefined) ?? props.label,
  "aria-orientation": props.orientation === "vertical" ? ("vertical" as const) : undefined,
}));
</script>

<template>
  <div
    v-bind="groupAriaAttrs"
    :data-orientation="props.orientation"
    :class="cn('ui-button-group', props.class)"
  >
    <slot />
  </div>
</template>

<style scoped lang="scss">
@use "./button";
</style>
