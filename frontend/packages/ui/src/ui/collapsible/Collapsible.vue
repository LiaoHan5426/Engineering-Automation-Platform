<script setup lang="ts">
import type { CollapsibleRootEmits, CollapsibleRootProps } from "reka-ui";
import { CollapsibleRoot } from "reka-ui";

const props = defineProps<Omit<CollapsibleRootProps, "open">>();
const open = defineModel<boolean | undefined>("open", { default: undefined });
const emit = defineEmits<CollapsibleRootEmits>();
</script>

<template>
  <CollapsibleRoot
    v-if="open !== undefined"
    v-slot="{ open: currentOpen }"
    :open="open"
    :default-open="props.defaultOpen"
    :disabled="props.disabled"
    :unmount-on-hide="props.unmountOnHide"
    @update:open="
      open = $event;
      emit('update:open', $event);
    "
  >
    <slot :open="currentOpen" />
  </CollapsibleRoot>
  <CollapsibleRoot
    v-else
    v-slot="{ open: currentOpen }"
    :default-open="props.defaultOpen"
    :disabled="props.disabled"
    :unmount-on-hide="props.unmountOnHide"
    @update:open="emit('update:open', $event)"
  >
    <slot :open="currentOpen" />
  </CollapsibleRoot>
</template>
