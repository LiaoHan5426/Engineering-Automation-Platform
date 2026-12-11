<script setup lang="ts">
import type { SelectRootEmits, SelectRootProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { SelectRoot } from "reka-ui";
import SelectContent from "./SelectContent.vue";
import SelectItem from "./SelectItem.vue";
import SelectTrigger from "./SelectTrigger.vue";
import SelectValue from "./SelectValue.vue";
import type { SelectOption } from "./types";

const props = withDefaults(
  defineProps<
    Omit<SelectRootProps, "open" | "modelValue"> & {
      options?: readonly SelectOption[];
      id?: string;
      placeholder?: string;
      class?: HTMLAttributes["class"];
    }
  >(),
  {
    placeholder: "请选择",
  },
);
const emits = defineEmits<SelectRootEmits>();
const open = defineModel<boolean | undefined>("open", { default: undefined });
const model = defineModel<string | undefined>({ default: undefined });
</script>

<template>
  <SelectRoot
    v-if="model !== undefined"
    :model-value="model"
    :default-value="props.defaultValue"
    :disabled="props.disabled"
    :required="props.required"
    :name="props.name"
    :dir="props.dir"
    :by="props.by"
    :open="open"
    :default-open="props.defaultOpen"
    @update:model-value="
      model = $event as string;
      emits('update:modelValue', $event);
    "
    @update:open="
      open = $event;
      emits('update:open', $event);
    "
  >
    <template v-if="props.options">
      <SelectTrigger :id="props.id" :class="props.class">
        <SelectValue :placeholder="props.placeholder" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem
          v-for="option in props.options"
          :key="option.value"
          :value="option.value"
          :disabled="option.disabled"
        >
          {{ option.label }}
        </SelectItem>
      </SelectContent>
    </template>
    <slot v-else />
  </SelectRoot>
  <SelectRoot
    v-else
    :default-value="props.defaultValue"
    :disabled="props.disabled"
    :required="props.required"
    :name="props.name"
    :dir="props.dir"
    :by="props.by"
    :default-open="props.defaultOpen"
    @update:model-value="emits('update:modelValue', $event)"
    @update:open="emits('update:open', $event)"
  >
    <template v-if="props.options">
      <SelectTrigger :id="props.id" :class="props.class">
        <SelectValue :placeholder="props.placeholder" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem
          v-for="option in props.options"
          :key="option.value"
          :value="option.value"
          :disabled="option.disabled"
        >
          {{ option.label }}
        </SelectItem>
      </SelectContent>
    </template>
    <slot v-else />
  </SelectRoot>
</template>
