<script setup lang="ts">
import type { RadioGroupRootEmits, RadioGroupRootProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { RadioGroupRoot, useForwardPropsEmits } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<RadioGroupRootProps & { class?: HTMLAttributes["class"] }>();
const emits = defineEmits<RadioGroupRootEmits>();
const forwarded = useForwardPropsEmits(props, emits);
</script>

<template>
  <RadioGroupRoot v-bind="forwarded" :class="cn('ui-radio-group', props.class)">
    <slot />
  </RadioGroupRoot>
</template>

<style scoped lang="scss">
.ui-radio-group {
  display: grid;
  gap: 8px;
}
</style>
