<script setup lang="ts">
import { Tippy } from "vue-tippy";

withDefaults(
  defineProps<{
    content?: string;
    placement?: "top" | "bottom" | "left" | "right";
    trigger?: string;
    interactive?: boolean;
    arrow?: boolean;
    maxWidth?: number | string;
  }>(),
  {
    placement: "top",
    trigger: "mouseenter focus",
    interactive: false,
    arrow: true,
    maxWidth: 320,
  },
);
</script>

<template>
  <Tippy
    :content="content"
    :placement="placement"
    :trigger="trigger"
    :interactive="interactive"
    :arrow="arrow"
    :max-width="maxWidth"
    theme="eap"
  >
    <slot />
    <template v-if="$slots.content" #content>
      <slot name="content" />
    </template>
  </Tippy>
</template>

<style lang="scss">
.tippy-box[data-theme~="eap"] {
  background: var(--eap-surface);
  color: var(--eap-text);
  border: 1px solid var(--eap-border);
  border-radius: 8px;
  box-shadow: var(--eap-shadow-md);
  font-size: 13px;
}

.tippy-box[data-theme~="eap"] > .tippy-arrow::before {
  color: var(--eap-surface);
}
</style>
