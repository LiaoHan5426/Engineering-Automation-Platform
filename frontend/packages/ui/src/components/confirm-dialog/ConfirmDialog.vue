<script setup lang="ts">
import Button from "../../ui/button/Button.vue";
import ModalDialog from "../modal-dialog/ModalDialog.vue";

/**
 * Confirmation dialog with attribute-driven copy and actions.
 * Emits `confirm` (dialog stays open while `loading`, caller closes via
 * v-model) and `cancel`; closing by backdrop/Esc also emits `cancel`.
 */
const props = withDefaults(
  defineProps<{
    title: string;
    message?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    loading?: boolean;
    danger?: boolean;
    contentClass?: string;
  }>(),
  {
    confirmLabel: "确认",
    cancelLabel: "取消",
    loading: false,
    danger: false,
  },
);
const open = defineModel<boolean>("open", { default: false });
const emit = defineEmits<{
  confirm: [];
  cancel: [];
}>();

let suppressCancel = false;
function onOpenChange(value: unknown) {
  if (value !== false) return;
  if (!suppressCancel) emit("cancel");
  suppressCancel = false;
}
function cancel() {
  suppressCancel = true;
  open.value = false;
  emit("cancel");
}
</script>

<template>
  <ModalDialog
    v-model:open="open"
    :title="props.title"
    :content-class="props.contentClass"
    :show-close-button="false"
    @update:open="onOpenChange"
  >
    <p v-if="props.message" class="ui-confirm-message">{{ props.message }}</p>
    <slot />
    <template #footer>
      <Button variant="outline" :disabled="props.loading" @click="cancel">
        {{ props.cancelLabel }}
      </Button>
      <Button
        :variant="props.danger ? 'destructive' : 'default'"
        :loading="props.loading"
        @click="emit('confirm')"
      >
        {{ props.confirmLabel }}
      </Button>
    </template>
  </ModalDialog>
</template>

<style scoped lang="scss">
.ui-confirm-message {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--eap-text);
  overflow-wrap: anywhere;
}
</style>
