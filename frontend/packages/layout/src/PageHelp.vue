<script setup lang="ts">
import { Disclosure } from "@eap/ui";
const props = withDefaults(
  defineProps<{ summary?: string; open: boolean; variant?: "page" | "chat" }>(),
  { summary: "操作提示与相关页面", variant: "page" },
);
const emit = defineEmits<{ "update:open": [open: boolean] }>();
function toggle(event: MouseEvent) {
  event.preventDefault();
  emit("update:open", !props.open);
}
</script>
<template>
  <Disclosure
    class="page-help"
    :class="{ 'page-help--chat': variant === 'chat' }"
    :open="open"
    :summary="summary"
    @summary-click="toggle"
  >
    <div class="page-help__body">
      <slot />
      <div v-if="$slots.related" class="page-help__related"><slot name="related" /></div>
    </div>
  </Disclosure>
</template>
<style scoped lang="scss">
@use "@eap/theme/scss" as theme;
@layer components {
  .page-help {
    min-width: 0;
    margin: -8px 0 24px;
    font-size: 12px;
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 6px;
  }
  :deep(summary) {
    box-sizing: border-box;
    min-height: 40px;
    padding: 10px 14px;
    color: var(--eap-muted);
    cursor: pointer;
    @include theme.focus-ring;
  }
  .page-help[open] :deep(summary) {
    color: var(--eap-text);
    border-bottom: 1px solid var(--eap-border);
  }
  [class~="page-help__body"] {
    padding: 12px 14px;
    overflow-wrap: anywhere;
  }
  [class~="page-help__body"] :deep(p) {
    margin: 0 0 6px;
    line-height: 1.85;
    color: var(--eap-muted);
  }
  [class~="page-help__related"] {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  [class~="page-help--chat"] {
    flex: 0 0 auto;
    margin: 0;
    background: var(--eap-bg);
    border: 0;
    border-bottom: 1px solid var(--eap-border);
    border-radius: 0;
  }
  [class~="page-help--chat"] :deep(summary) {
    min-height: 36px;
    padding: 6px 20px;
  }
  [class~="page-help--chat"] [class~="page-help__body"] {
    box-sizing: border-box;
    max-height: 180px;
    padding: 12px 20px;
    overflow: auto;
    overscroll-behavior: contain;
  }
  @media (width <= 760px) {
    .page-help:not([class~="page-help--chat"]) {
      margin-top: 0;
      margin-bottom: 20px;
    }
    .page-help :deep(summary) {
      min-height: 44px;
    }
  }
  @media (height <= 600px) {
    [class~="page-help--chat"] [class~="page-help__body"] {
      max-height: none;
      overflow: visible;
    }
  }
}
</style>
