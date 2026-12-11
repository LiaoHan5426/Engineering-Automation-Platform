<script setup lang="ts">
import type { ToggleGroupItemProps } from "reka-ui";
import { ToggleGroupItem } from "reka-ui";
import { computed, inject } from "vue";
import type { ComputedRef, HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";
import { toggleVariants } from "./variants";
import type { ToggleVariants } from "./variants";

const props = defineProps<
  ToggleGroupItemProps & {
    class?: HTMLAttributes["class"];
    variant?: ToggleVariants["variant"];
    size?: ToggleVariants["size"];
  }
>();
const context = inject<{
  variant: ComputedRef<ToggleVariants["variant"]>;
  size: ComputedRef<ToggleVariants["size"]>;
} | null>("eap-toggle-group", null);
const delegated = computed(() => {
  const { class: _class, variant: _variant, size: _size, ...rest } = props;
  return rest;
});
</script>

<template>
  <ToggleGroupItem
    v-bind="delegated"
    :class="
      cn(
        toggleVariants({
          variant: props.variant ?? context?.variant.value,
          size: props.size ?? context?.size.value,
        }),
        props.class,
      )
    "
  >
    <slot />
  </ToggleGroupItem>
</template>

<style scoped lang="scss">
@use "./toggle";
</style>
