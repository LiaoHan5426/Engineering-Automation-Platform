<script setup lang="ts">
import type { ToggleEmits, ToggleProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { Toggle, useForwardPropsEmits } from "reka-ui";
import { cn } from "../../lib/utils";
import { toggleVariants } from "./variants";
import type { ToggleVariants } from "./variants";

const props = withDefaults(
  defineProps<
    ToggleProps & {
      class?: HTMLAttributes["class"];
      variant?: ToggleVariants["variant"];
      size?: ToggleVariants["size"];
    }
  >(),
  { variant: "default", size: "default" },
);
const emits = defineEmits<ToggleEmits>();
const delegated = computed(() => {
  const { class: _class, variant: _variant, size: _size, ...rest } = props;
  return rest;
});
const forwarded = useForwardPropsEmits(delegated, emits);
</script>

<template>
  <Toggle
    v-bind="forwarded"
    :class="cn(toggleVariants({ variant: props.variant, size: props.size }), props.class)"
  >
    <slot />
  </Toggle>
</template>

<style scoped lang="scss">
@use "./toggle";
</style>
