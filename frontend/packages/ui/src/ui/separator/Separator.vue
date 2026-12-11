<script setup lang="ts">
import type { SeparatorProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { Separator } from "reka-ui";
import { cn } from "../../lib/utils";

const props = withDefaults(defineProps<SeparatorProps & { class?: HTMLAttributes["class"] }>(), {
  orientation: "horizontal",
  decorative: true,
});
</script>

<template>
  <Separator
    v-bind="props"
    :class="cn('ui-separator', `ui-separator-${props.orientation}`, props.class)"
  />
</template>

<style scoped lang="scss">
.ui-separator {
  flex-shrink: 0;
  background: var(--eap-border);
}
.ui-separator-horizontal {
  width: 100%;
  height: 1px;
}
.ui-separator-vertical {
  width: 1px;
  height: 100%;
}
</style>
