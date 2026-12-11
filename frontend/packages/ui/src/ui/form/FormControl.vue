<script setup lang="ts">
import { computed } from "vue";
import { useFormField } from "./useFormField";

const { error, formDescriptionId, formItemId, formMessageId } = useFormField();
const describedBy = computed(() =>
  error.value ? `${formDescriptionId} ${formMessageId}` : formDescriptionId,
);
</script>
<template>
  <slot
    :id="formItemId"
    :aria-describedby="describedBy"
    :aria-invalid="!!error"
    :described-by="describedBy"
    :invalid="!!error"
  />
</template>
