<script setup lang="ts">
import type { DialogTitleProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { DialogTitle } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<DialogTitleProps & { class?: HTMLAttributes["class"] }>();
</script>

<template>
  <DialogTitle v-bind="props" :class="cn('ui-dialog-title', props.class)"><slot /></DialogTitle>
</template>

<style scoped lang="scss">
.ui-dialog-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
}
</style>
