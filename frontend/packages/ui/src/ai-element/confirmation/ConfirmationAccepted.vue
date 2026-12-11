<script setup lang="ts">
import { inject } from "vue";
import { confirmationKey } from "./context";

const ctx = inject(confirmationKey);
</script>

<template>
  <template
    v-if="ctx?.state.value !== 'approval-requested' && ctx?.approval.value?.approved === true"
  >
    <slot />
  </template>
</template>
