<script setup lang="ts">
import type { AlertDialogCancelProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { AlertDialogCancel } from "reka-ui";
import { cn } from "../../lib/utils";
import { buttonVariants } from "../button/variants";
import type { ButtonVariants } from "../button/variants";

const props = withDefaults(
  defineProps<
    AlertDialogCancelProps & {
      class?: HTMLAttributes["class"];
      variant?: ButtonVariants["variant"];
    }
  >(),
  { variant: "outline" },
);
const delegated = computed(() => {
  const { class: _class, variant: _variant, ...rest } = props;
  return rest;
});
</script>

<template>
  <AlertDialogCancel
    v-bind="delegated"
    :class="cn(buttonVariants({ variant: props.variant }), props.class)"
  >
    <slot />
  </AlertDialogCancel>
</template>

<style scoped lang="scss">
@use "../button/button";
</style>
