<script setup lang="ts">
import Dialog from "../../ui/dialog/Dialog.vue";
import DialogContent from "../../ui/dialog/DialogContent.vue";
import DialogDescription from "../../ui/dialog/DialogDescription.vue";
import DialogFooter from "../../ui/dialog/DialogFooter.vue";
import DialogHeader from "../../ui/dialog/DialogHeader.vue";
import DialogTitle from "../../ui/dialog/DialogTitle.vue";

/**
 * Attribute-driven dialog composed from the Dialog primitives.
 * Common cases pass `title`/`description` as props and use the default
 * slot for the body plus `#footer` for actions; `#header` replaces the
 * whole title block for fully custom layouts.
 */
const props = withDefaults(
  defineProps<{
    title: string;
    description?: string;
    showCloseButton?: boolean;
    contentClass?: string;
  }>(),
  { showCloseButton: true },
);
const open = defineModel<boolean>("open", { default: false });
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent :class="props.contentClass" :show-close-button="props.showCloseButton">
      <slot name="header">
        <DialogHeader>
          <DialogTitle>{{ props.title }}</DialogTitle>
          <DialogDescription v-if="props.description">
            {{ props.description }}
          </DialogDescription>
        </DialogHeader>
      </slot>
      <slot />
      <DialogFooter v-if="$slots.footer">
        <slot name="footer" />
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
