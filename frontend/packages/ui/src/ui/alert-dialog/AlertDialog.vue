<script setup lang="ts">
import type { AlertDialogEmits, AlertDialogProps } from "reka-ui";
import { AlertDialogRoot } from "reka-ui";

const props = defineProps<Omit<AlertDialogProps, "open">>();
const open = defineModel<boolean | undefined>("open", { default: undefined });
const emit = defineEmits<AlertDialogEmits>();
</script>

<template>
  <AlertDialogRoot
    v-if="open !== undefined"
    :open="open"
    :default-open="props.defaultOpen"
    @update:open="
      open = $event;
      emit('update:open', $event);
    "
  >
    <slot />
  </AlertDialogRoot>
  <AlertDialogRoot
    v-else
    :default-open="props.defaultOpen"
    @update:open="emit('update:open', $event)"
  >
    <slot />
  </AlertDialogRoot>
</template>
