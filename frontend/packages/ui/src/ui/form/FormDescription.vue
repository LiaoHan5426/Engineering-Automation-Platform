<script setup lang="ts">
import { useFormField } from "./useFormField";

const { formDescriptionId } = useFormField();
</script>
<template>
  <p :id="formDescriptionId" class="form-description" data-slot="form-description"><slot /></p>
</template>
<style scoped lang="scss">
@layer components {
  .form-description {
    margin: 0;
    font-size: 12px;
    color: var(--eap-muted);
  }
}
</style>
