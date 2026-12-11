<script setup lang="ts">
import type { TabsContentProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed, inject } from "vue";
import { TabsContent } from "reka-ui";
import { cn } from "../../lib/utils";
import { TABS_VARIANT_KEY } from "./context";

const props = defineProps<TabsContentProps & { class?: HTMLAttributes["class"] }>();
const variant = inject(
  TABS_VARIANT_KEY,
  computed(() => "line" as const),
);
const delegated = computed(() => {
  const { class: _class, ...rest } = props;
  return rest;
});
</script>

<template>
  <TabsContent
    v-bind="delegated"
    :data-variant="variant"
    :class="cn('ui-tabs-content', props.class)"
  >
    <slot />
  </TabsContent>
</template>

<style scoped lang="scss">
@use "@eap/theme/scss" as theme;

.ui-tabs-content {
  flex: 1;
  padding: 14px 16px;
  margin-top: 12px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--eap-text);
  outline: none;
  background: var(--eap-bg);
  border: 1px solid var(--eap-border);
  border-radius: var(--eap-radius);
  @include theme.focus-ring(2px);

  &[data-variant="card"] {
    margin-top: 0;
    background: var(--eap-surface);
    border-top: none;
    border-radius: 0 0 var(--eap-radius) var(--eap-radius);
  }
}
</style>
