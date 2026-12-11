<script setup lang="ts">
import type { TooltipRootEmits, TooltipRootProps } from "reka-ui";
import { TooltipRoot } from "reka-ui";

const props = defineProps<Omit<TooltipRootProps, "open">>();
const open = defineModel<boolean | undefined>("open", { default: undefined });
const emit = defineEmits<TooltipRootEmits>();
</script>

<template>
  <TooltipRoot
    v-if="open !== undefined"
    :open="open"
    :default-open="props.defaultOpen"
    :delay-duration="props.delayDuration"
    :disable-hoverable-content="props.disableHoverableContent"
    @update:open="
      open = $event;
      emit('update:open', $event);
    "
  >
    <slot />
  </TooltipRoot>
  <TooltipRoot
    v-else
    :default-open="props.defaultOpen"
    :delay-duration="props.delayDuration"
    :disable-hoverable-content="props.disableHoverableContent"
    @update:open="emit('update:open', $event)"
  >
    <slot />
  </TooltipRoot>
</template>
