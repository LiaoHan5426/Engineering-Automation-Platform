<script setup lang="ts">
import type { DialogRootEmits, DialogRootProps } from "reka-ui";
import { DialogRoot } from "reka-ui";

const props = withDefaults(defineProps<Omit<DialogRootProps, "open">>(), {
  modal: true,
});
const open = defineModel<boolean | undefined>("open", { default: undefined });
const emit = defineEmits<DialogRootEmits>();
</script>

<template>
  <DialogRoot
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
  </DialogRoot>
  <DialogRoot
    v-else
    :default-open="props.defaultOpen"
    :modal="props.modal"
    @update:open="emit('update:open', $event)"
  >
    <slot />
  </DialogRoot>
</template>
