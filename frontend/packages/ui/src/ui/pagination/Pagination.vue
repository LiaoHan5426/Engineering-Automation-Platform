<script setup lang="ts">
import type { PaginationRootEmits, PaginationRootProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { PaginationRoot, useForwardPropsEmits } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<PaginationRootProps & { class?: HTMLAttributes["class"] }>();
const emits = defineEmits<PaginationRootEmits>();
const delegated = computed(() => {
  const { class: _class, ...rest } = props;
  return rest;
});
const forwarded = useForwardPropsEmits(delegated, emits);
</script>

<template>
  <PaginationRoot v-bind="forwarded" :class="cn('ui-pagination', props.class)">
    <slot />
  </PaginationRoot>
</template>

<style scoped lang="scss">
.ui-pagination {
  display: flex;
  justify-content: center;
  margin: 0 auto;
}
</style>
