<script setup lang="ts">
import { ref, watch } from "vue";
import Button from "../button/Button.vue";
import Dialog from "../dialog/Dialog.vue";
import DialogContent from "../dialog/DialogContent.vue";
import DialogDescription from "../dialog/DialogDescription.vue";
import DialogFooter from "../dialog/DialogFooter.vue";
import DialogHeader from "../dialog/DialogHeader.vue";
import DialogTitle from "../dialog/DialogTitle.vue";
import Icon from "../icon/Icon.vue";
import Input from "../input/Input.vue";

import type { MessageBoxType } from "./types";
export type { MessageBoxType } from "./types";

const props = withDefaults(
  defineProps<{
    open: boolean;
    title?: string;
    message?: string;
    type?: MessageBoxType;
    showCancelButton?: boolean;
    showInput?: boolean;
    inputValue?: string;
    inputPlaceholder?: string;
    inputPattern?: RegExp;
    inputErrorMessage?: string;
    inputValidator?: (value: string) => boolean | string;
    confirmButtonText?: string;
    cancelButtonText?: string;
    danger?: boolean;
  }>(),
  {
    title: "提示",
    message: "",
    showCancelButton: false,
    showInput: false,
    inputValue: "",
    inputPlaceholder: "请输入内容",
    inputErrorMessage: "输入格式不正确",
    confirmButtonText: "确定",
    cancelButtonText: "取消",
    danger: false,
  },
);

const emits = defineEmits<{
  confirm: [value: string];
  cancel: [reason: "cancel" | "close"];
}>();

const localInput = ref(props.inputValue);
const errorText = ref("");

watch(
  () => [props.open, props.inputValue],
  () => {
    localInput.value = props.inputValue;
    errorText.value = "";
  },
);

const iconMap: Record<MessageBoxType, string> = {
  info: "lucide:info",
  success: "lucide:check-circle-2",
  warning: "lucide:alert-triangle",
  error: "lucide:x-circle",
};

function validate(): boolean {
  if (!props.showInput) return true;
  if (props.inputValidator) {
    const res = props.inputValidator(localInput.value);
    if (res !== true) {
      errorText.value = typeof res === "string" ? res : props.inputErrorMessage;
      return false;
    }
  }
  if (props.inputPattern && !props.inputPattern.test(localInput.value)) {
    errorText.value = props.inputErrorMessage;
    return false;
  }
  errorText.value = "";
  return true;
}

function handleConfirm() {
  if (!validate()) return;
  emits("confirm", localInput.value);
}

function handleOpenChange(next: unknown) {
  if (next === false) {
    emits("cancel", "close");
  }
}
</script>

<template>
  <Dialog :open="props.open" @update:open="handleOpenChange">
    <DialogContent :show-close-button="true" style="max-width: 420px">
      <DialogHeader>
        <DialogTitle class="ui-msgbox-title">
          <Icon
            v-if="props.type"
            :icon="iconMap[props.type]"
            :data-type="props.type"
            class="ui-msgbox-icon"
          />
          <span>{{ props.title }}</span>
        </DialogTitle>
        <DialogDescription v-if="props.message" class="ui-msgbox-desc">
          {{ props.message }}
        </DialogDescription>
      </DialogHeader>

      <div v-if="props.showInput" class="ui-msgbox-input-wrap">
        <Input
          v-model="localInput"
          :placeholder="props.inputPlaceholder"
          :aria-invalid="errorText ? 'true' : undefined"
          @keydown.enter.prevent="handleConfirm"
        />
        <p v-if="errorText" class="ui-msgbox-error">{{ errorText }}</p>
      </div>

      <DialogFooter>
        <Button v-if="props.showCancelButton" variant="outline" @click="emits('cancel', 'cancel')">
          {{ props.cancelButtonText }}
        </Button>
        <Button :variant="props.danger ? 'destructive' : 'default'" @click="handleConfirm">
          {{ props.confirmButtonText }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<style scoped lang="scss">
.ui-msgbox-title {
  display: inline-flex;
  gap: 8px;
  align-items: center;
}

.ui-msgbox-icon {
  flex-shrink: 0;
  width: 18px;
  height: 18px;

  &[data-type="info"] {
    color: var(--eap-accent);
  }
  &[data-type="success"] {
    color: var(--eap-success);
  }
  &[data-type="warning"] {
    color: var(--eap-warning);
  }
  &[data-type="error"] {
    color: var(--eap-danger);
  }
}

.ui-msgbox-desc {
  margin-top: 6px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--eap-text);
}

.ui-msgbox-input-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.ui-msgbox-error {
  margin: 0;
  font-size: 12px;
  color: var(--eap-danger);
}
</style>
