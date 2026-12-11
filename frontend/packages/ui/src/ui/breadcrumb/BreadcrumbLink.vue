<script setup lang="ts">
import type { PrimitiveProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { useAttrs, useSlots } from "vue";
import { Primitive } from "reka-ui";
import { hasReadableSlotText, resolveInteractiveAria } from "../../lib/aria";
import type { AriaProps } from "../../lib/aria";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<
    PrimitiveProps & {
      class?: HTMLAttributes["class"];
      disabled?: boolean;
      current?: AriaProps["aria-current"];
    } & /* @vue-ignore */ AriaProps
  >(),
  {
    as: "a",
    disabled: false,
    current: undefined,
  },
);
const attrs = useAttrs();
const slots = useSlots();
function getAriaAttrs() {
  return resolveInteractiveAria(
    {
      disabled: props.disabled,
      nativeDisabled: false,
      current: props.current,
      hasReadableText: hasReadableSlotText(slots.default?.()),
    },
    attrs,
  );
}
</script>

<template>
  <Primitive
    :as="props.as"
    :as-child="props.asChild"
    v-bind="getAriaAttrs()"
    :class="cn('ui-breadcrumb-link', props.class)"
  >
    <slot />
  </Primitive>
</template>

<style scoped lang="scss">
.ui-breadcrumb-link {
  color: inherit;
  text-decoration: none;
  transition: color 0.15s ease;

  &:hover {
    color: var(--eap-text);
  }
}
</style>
