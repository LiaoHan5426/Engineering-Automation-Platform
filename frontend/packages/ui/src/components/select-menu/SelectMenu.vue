<script setup lang="ts">
import type { SelectMenuOption } from "./types";
import Select from "../../ui/select/Select.vue";

/**
 * Compatibility wrapper around `Select` with `options`.
 * Prefer `<Select :options="..." />` directly.
 */
withDefaults(
  defineProps<{
    options: readonly SelectMenuOption[];
    placeholder?: string;
    disabled?: boolean;
    name?: string;
    class?: string;
  }>(),
  { placeholder: "请选择", disabled: false },
);
const model = defineModel<string>({ default: "" });
</script>

<template>
  <Select
    v-model="model"
    :options="options"
    :placeholder="placeholder"
    :disabled="disabled"
    :name="name"
    :class="$props.class"
  />
</template>
