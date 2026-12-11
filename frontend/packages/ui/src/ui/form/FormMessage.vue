<script setup lang="ts">
import { useFormField } from "./useFormField";

const { error, formMessageId } = useFormField();
</script>
<template>
  <p v-if="error" :id="formMessageId" class="form-message" data-slot="form-message">{{ error }}</p>
</template>
<style scoped lang="scss">
@layer components {
  .form-message {
    margin: 0;
    font-size: 12px;
    color: var(--eap-accent);
  }
}
</style>
