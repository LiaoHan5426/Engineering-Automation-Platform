<script setup lang="ts">
import { computed, provide } from "vue";
import type { AppForm } from "./injectionKeys";
import { FORM_CONTEXT } from "./injectionKeys";

const props = defineProps<{ form?: AppForm }>();
const emit = defineEmits<{ submit: [event: Event] }>();
provide(
  FORM_CONTEXT,
  computed(() => props.form),
);

async function onSubmit(event: Event) {
  if (props.form) await props.form.handleSubmit();
  emit("submit", event);
}
</script>
<template>
  <form @submit.prevent="onSubmit"><slot /></form>
</template>
