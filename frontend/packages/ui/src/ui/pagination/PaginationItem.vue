<script setup lang="ts">
import type { PaginationListItemProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed, useAttrs } from "vue";
import { PaginationListItem } from "reka-ui";
import { resolveInteractiveAria } from "../../lib/aria";
import type { AriaProps } from "../../lib/aria";
import { cn } from "../../lib/utils";
import { buttonVariants } from "../button/variants";
import type { ButtonVariants } from "../button/variants";

const props = withDefaults(
  defineProps<
    PaginationListItemProps & {
      class?: HTMLAttributes["class"];
      isActive?: boolean;
      size?: ButtonVariants["size"];
    } & /* @vue-ignore */ AriaProps
  >(),
  { isActive: false, size: "icon" },
);
const attrs = useAttrs();
const delegated = computed(() => {
  const { class: _class, isActive: _isActive, size: _size, ...rest } = props;
  return rest;
});
const ariaAttrs = computed(() =>
  resolveInteractiveAria({ current: props.isActive ? "page" : undefined }, attrs),
);
</script>

<template>
  <PaginationListItem
    v-bind="{ ...delegated, ...ariaAttrs }"
    :class="
      cn(
        buttonVariants({ variant: props.isActive ? 'outline' : 'ghost', size: props.size }),
        'ui-pagination-item',
        props.class,
      )
    "
  >
    <slot />
  </PaginationListItem>
</template>

<style scoped lang="scss">
@use "../button/button";

.ui-pagination-item {
  list-style: none;
}
</style>
