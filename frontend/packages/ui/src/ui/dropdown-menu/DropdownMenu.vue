<script setup lang="ts">
import type { DropdownMenuRootEmits, DropdownMenuRootProps } from "reka-ui";
import { DropdownMenuRoot } from "reka-ui";

const props = defineProps<Omit<DropdownMenuRootProps, "open">>();
const open = defineModel<boolean | undefined>("open", { default: undefined });
const emit = defineEmits<DropdownMenuRootEmits>();
</script>

<template>
  <DropdownMenuRoot
    v-if="open !== undefined"
    :open="open"
    :default-open="props.defaultOpen"
    :modal="props.modal"
    :dir="props.dir"
    @update:open="
      open = $event;
      emit('update:open', $event);
    "
  >
    <slot />
  </DropdownMenuRoot>
  <DropdownMenuRoot
    v-else
    :default-open="props.defaultOpen"
    :modal="props.modal"
    :dir="props.dir"
    @update:open="emit('update:open', $event)"
  >
    <slot />
  </DropdownMenuRoot>
</template>
