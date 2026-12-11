<script setup lang="ts">
import Sheet from "../../ui/sheet/Sheet.vue";
import SheetContent from "../../ui/sheet/SheetContent.vue";
import SheetTitle from "../../ui/sheet/SheetTitle.vue";
import type { SheetVariants } from "../../ui/sheet/variants";

/**
 * Side navigation drawer composed from the Sheet primitives.
 * The caller renders its own trigger and binds `v-model:open`;
 * focus trapping and backdrop dismissal come from reka.
 */
withDefaults(
  defineProps<{
    title: string;
    side?: SheetVariants["side"];
    contentClass?: string;
    showCloseButton?: boolean;
  }>(),
  { side: "left", showCloseButton: false },
);
const open = defineModel<boolean>("open", { default: false });
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent
      :side="side"
      :class="contentClass"
      :show-close-button="showCloseButton"
      :aria-label="title"
    >
      <SheetTitle class="ui-nav-drawer-title">{{ title }}</SheetTitle>
      <slot />
    </SheetContent>
  </Sheet>
</template>

<style scoped lang="scss">
.ui-nav-drawer-title {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  white-space: nowrap;
  clip-path: inset(50%);
}
</style>
