<script setup lang="ts">
import type { AvatarRootProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { AvatarRoot } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<AvatarRootProps & { class?: HTMLAttributes["class"] }>();
</script>

<template>
  <AvatarRoot v-bind="props" :class="cn('ui-avatar', props.class)"><slot /></AvatarRoot>
</template>

<style scoped lang="scss">
.ui-avatar {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  overflow: hidden;
  user-select: none;
  border-radius: 50%;
}
</style>
