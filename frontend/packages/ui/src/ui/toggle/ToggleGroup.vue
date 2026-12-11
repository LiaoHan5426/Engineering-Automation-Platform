<script setup lang="ts">
import type { ToggleGroupRootEmits, ToggleGroupRootProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed, provide } from "vue";
import { ToggleGroupRoot, useForwardPropsEmits } from "reka-ui";
import { cn } from "../../lib/utils";
import type { ToggleVariants } from "./variants";

const props = defineProps<
  ToggleGroupRootProps & {
    class?: HTMLAttributes["class"];
    variant?: ToggleVariants["variant"];
    size?: ToggleVariants["size"];
  }
>();
const emits = defineEmits<ToggleGroupRootEmits>();
const delegated = computed(() => {
  const { class: _class, variant: _variant, size: _size, ...rest } = props;
  return rest;
});
const forwarded = useForwardPropsEmits(delegated, emits);
provide("eap-toggle-group", {
  variant: computed(() => props.variant),
  size: computed(() => props.size),
});
</script>

<template>
  <ToggleGroupRoot v-bind="forwarded" :class="cn('ui-toggle-group', props.class)">
    <slot />
  </ToggleGroupRoot>
</template>

<style scoped lang="scss">
.ui-toggle-group {
  display: inline-flex;
  gap: 2px;
  align-items: center;
}
</style>
