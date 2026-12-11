<script setup lang="ts">
import { computed } from "vue";
import { useFormField } from "./useFormField";

const { error, formItemId } = useFormField();
const invalid = computed(() => !!error.value);
</script>
<template>
  <label class="form-label" data-slot="form-label" :data-error="invalid" :for="formItemId">
    <slot />
  </label>
</template>
<style scoped lang="scss">
@layer components {
  .form-label {
    color: var(--eap-text);
  }
  .form-label[data-error="true"] {
    color: var(--eap-accent);
  }
}
</style>
