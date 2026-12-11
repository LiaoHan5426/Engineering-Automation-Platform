<script setup lang="ts">
import type { AlertDialogTitleProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { AlertDialogTitle } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<AlertDialogTitleProps & { class?: HTMLAttributes["class"] }>();
</script>

<template>
  <AlertDialogTitle v-bind="props" :class="cn('ui-alert-dialog-title', props.class)">
    <slot />
  </AlertDialogTitle>
</template>

<style scoped lang="scss">
.ui-alert-dialog-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
}
</style>
