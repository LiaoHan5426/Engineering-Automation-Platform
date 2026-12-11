<script setup lang="ts">
import { Popover } from "../../ui/popover";

const props = withDefaults(
  defineProps<{
    open?: boolean;
  }>(),
  {
    open: undefined,
  },
);

const emit = defineEmits<{ "update:open": [value: boolean] }>();
</script>

<template>
  <Popover :open="props.open" @update:open="emit('update:open', Boolean($event))">
    <slot />
  </Popover>
</template>
