<script setup lang="ts">
import type { PopoverRootEmits, PopoverRootProps } from "reka-ui";
import { PopoverRoot } from "reka-ui";

const props = defineProps<Omit<PopoverRootProps, "open">>();
const open = defineModel<boolean | undefined>("open", { default: undefined });
const emit = defineEmits<PopoverRootEmits>();
</script>

<template>
  <PopoverRoot
    v-if="open !== undefined"
    :open="open"
    :default-open="props.defaultOpen"
    :modal="props.modal"
    @update:open="
      open = $event;
      emit('update:open', $event);
    "
  >
    <slot />
  </PopoverRoot>
  <PopoverRoot
    v-else
    :default-open="props.defaultOpen"
    :modal="props.modal"
    @update:open="emit('update:open', $event)"
  >
    <slot />
  </PopoverRoot>
</template>
