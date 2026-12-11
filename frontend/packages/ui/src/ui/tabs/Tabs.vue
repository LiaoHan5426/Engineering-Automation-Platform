<script setup lang="ts">
import type { TabsRootEmits, TabsRootProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import type { TabsVariant } from "./context";
import { computed, provide } from "vue";
import { TabsRoot } from "reka-ui";
import { TABS_VARIANT_KEY } from "./context";

const props = withDefaults(
  defineProps<
    Omit<TabsRootProps, "modelValue"> & {
      class?: HTMLAttributes["class"];
      variant?: TabsVariant;
    }
  >(),
  { variant: "line" },
);
const emits = defineEmits<TabsRootEmits>();
const model = defineModel<string | undefined>({ default: undefined });

const variantRef = computed<TabsVariant>(() => props.variant);
provide(TABS_VARIANT_KEY, variantRef);

const rootProps = computed(() => {
  const { variant: _variant, ...rest } = props;
  return rest;
});
</script>

<template>
  <TabsRoot
    v-if="model !== undefined"
    v-bind="rootProps"
    :model-value="model"
    @update:model-value="
      model = $event as string;
      emits('update:modelValue', $event);
    "
  >
    <slot />
  </TabsRoot>
  <TabsRoot v-else v-bind="rootProps" @update:model-value="emits('update:modelValue', $event)">
    <slot />
  </TabsRoot>
</template>
