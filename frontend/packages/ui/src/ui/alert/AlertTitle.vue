<script setup lang="ts">
import { cn } from "../../lib/utils";

const props = defineProps<{ class?: string }>();
</script>

<template>
  <h5 :class="cn('ui-alert-title', props.class)"><slot /></h5>
</template>

<style scoped lang="scss">
.ui-alert-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
}
</style>
