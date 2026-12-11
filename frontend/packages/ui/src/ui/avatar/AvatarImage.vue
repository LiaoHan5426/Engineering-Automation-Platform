<script setup lang="ts">
import type { AvatarImageProps } from "reka-ui";
import { AvatarImage } from "reka-ui";

const props = defineProps<AvatarImageProps>();
</script>

<template>
  <AvatarImage class="ui-avatar-image" v-bind="props" />
</template>

<style scoped lang="scss">
.ui-avatar-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
