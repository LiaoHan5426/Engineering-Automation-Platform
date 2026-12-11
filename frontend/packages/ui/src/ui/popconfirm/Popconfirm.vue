<script setup lang="ts">
import type { Component } from "vue";
import { ref } from "vue";
import Button from "../button/Button.vue";
import Icon from "../icon/Icon.vue";
import Popover from "../popover/Popover.vue";
import PopoverContent from "../popover/PopoverContent.vue";
import PopoverTrigger from "../popover/PopoverTrigger.vue";

const props = withDefaults(
  defineProps<{
    title: string;
    confirmButtonText?: string;
    cancelButtonText?: string;
    confirmButtonType?: "default" | "destructive";
    icon?: Component | string;
    iconColor?: string;
    hideIcon?: boolean;
    width?: number | string;
    disabled?: boolean;
  }>(),
  {
    confirmButtonText: "确认",
    cancelButtonText: "取消",
    confirmButtonType: "default",
    icon: "lucide:help-circle",
    iconColor: "#d97706",
    hideIcon: false,
    width: 220,
    disabled: false,
  },
);

const emits = defineEmits<{
  confirm: [];
  cancel: [];
}>();

const open = ref(false);

function handleOpenChange(next: unknown) {
  const val = Boolean(next);
  if (props.disabled && val) return;
  open.value = val;
}

function onCancel() {
  open.value = false;
  emits("cancel");
}

function onConfirm() {
  open.value = false;
  emits("confirm");
}
</script>

<template>
  <Popover :open="open" @update:open="handleOpenChange">
    <PopoverTrigger as-child>
      <slot v-if="$slots.default" />
      <slot v-else name="reference" />
    </PopoverTrigger>
    <PopoverContent
      :style="{
        width: typeof props.width === 'number' ? `${props.width}px` : props.width,
        padding: '12px 14px',
      }"
    >
      <div class="ui-popconfirm-body">
        <Icon
          v-if="!props.hideIcon && props.icon"
          :icon="props.icon"
          class="ui-popconfirm-icon"
          :style="props.iconColor ? { color: props.iconColor } : undefined"
        />
        <span class="ui-popconfirm-title">{{ props.title }}</span>
      </div>
      <div class="ui-popconfirm-actions">
        <Button size="sm" variant="ghost" @click="onCancel">
          {{ props.cancelButtonText }}
        </Button>
        <Button size="sm" :variant="props.confirmButtonType" @click="onConfirm">
          {{ props.confirmButtonText }}
        </Button>
      </div>
    </PopoverContent>
  </Popover>
</template>

<style scoped lang="scss">
.ui-popconfirm-body {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  font-size: 13px;
  line-height: 1.5;
  color: var(--eap-text);
}

.ui-popconfirm-icon {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  margin-top: 2px;
}

.ui-popconfirm-title {
  flex: 1;
  overflow-wrap: anywhere;
}

.ui-popconfirm-actions {
  display: flex;
  gap: 6px;
  justify-content: flex-end;
  margin-top: 10px;
}
</style>
