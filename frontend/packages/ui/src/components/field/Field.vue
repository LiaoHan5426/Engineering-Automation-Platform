<script setup lang="ts">
import { computed, useId } from "vue";
import type { InputTypeHTMLAttribute } from "vue";
import Input from "../../ui/input/Input.vue";
import Label from "../../ui/label/Label.vue";
import Select from "../../ui/select/Select.vue";
import Textarea from "../../ui/textarea/Textarea.vue";

const props = withDefaults(
  defineProps<{
    label: string;
    id?: string;
    type?: InputTypeHTMLAttribute;
    autocomplete?: string;
    modelValue?: string;
    file?: boolean;
    accept?: string;
    options?: { value: string; label: string }[];
    multiline?: boolean;
    disabled?: boolean;
    placeholder?: string;
  }>(),
  { disabled: false, multiline: false, file: false, modelValue: "", type: "text" },
);
const generatedId = useId();
const controlId = computed(() => props.id ?? generatedId);
// File selection extends the shared control because string modelValue cannot represent a File.
const emit = defineEmits<{
  "update:modelValue": [value: string];
  "file-change": [file: File | null];
}>();
function selectFile(event: Event) {
  emit("file-change", (event.target as HTMLInputElement).files?.[0] ?? null);
}
</script>
<template>
  <div class="field">
    <Label :for="controlId">{{ label }}</Label>
    <Select
      v-if="options"
      :id="controlId"
      :model-value="modelValue"
      :options="options"
      :placeholder="placeholder"
      :disabled="disabled"
      @update:model-value="emit('update:modelValue', String($event))"
    />
    <input
      v-else-if="file"
      type="file"
      :id="controlId"
      :accept="accept"
      :disabled="disabled"
      @change="selectFile"
    />
    <Textarea
      v-else-if="multiline"
      :id="controlId"
      :autocomplete="autocomplete"
      :model-value="modelValue"
      :placeholder="placeholder"
      :disabled="disabled"
      :rows="6"
      @update:model-value="emit('update:modelValue', $event as string)"
    />
    <Input
      v-else
      :id="controlId"
      :type="type"
      :autocomplete="autocomplete"
      :model-value="modelValue"
      :placeholder="placeholder"
      :disabled="disabled"
      @update:model-value="emit('update:modelValue', String($event))"
    />
  </div>
</template>
<style scoped lang="scss">
@layer components {
  .field {
    display: grid;
    gap: 8px;
    margin: 12px 0;
  }
  input[type="file"] {
    width: 100%;
    padding: 10px;
    font: inherit;
    color: var(--eap-text);
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: var(--eap-control-radius);
  }
}
</style>
