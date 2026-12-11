<script setup lang="ts">
import type { AlertDialogActionProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { AlertDialogAction } from "reka-ui";
import { cn } from "../../lib/utils";
import { buttonVariants } from "../button/variants";
import type { ButtonVariants } from "../button/variants";

const props = withDefaults(
  defineProps<
    AlertDialogActionProps & {
      class?: HTMLAttributes["class"];
      variant?: ButtonVariants["variant"];
    }
  >(),
  { variant: "default" },
);
const delegated = computed(() => {
  const { class: _class, variant: _variant, ...rest } = props;
  return rest;
});
</script>

<template>
  <AlertDialogAction
    v-bind="delegated"
    :class="cn(buttonVariants({ variant: props.variant }), props.class)"
  >
    <slot />
  </AlertDialogAction>
</template>

<style scoped lang="scss">
@use "../button/button";
</style>
