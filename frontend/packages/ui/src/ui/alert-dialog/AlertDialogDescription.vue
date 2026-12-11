<script setup lang="ts">
import type { AlertDialogDescriptionProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { AlertDialogDescription } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<AlertDialogDescriptionProps & { class?: HTMLAttributes["class"] }>();
</script>

<template>
  <AlertDialogDescription v-bind="props" :class="cn('ui-alert-dialog-description', props.class)">
    <slot />
  </AlertDialogDescription>
</template>

<style scoped lang="scss">
.ui-alert-dialog-description {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--eap-muted);
}
</style>
