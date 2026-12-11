<script setup lang="ts">
import { computed } from "vue";
import Collapsible from "../../ui/collapsible/Collapsible.vue";
import CollapsibleContent from "../../ui/collapsible/CollapsibleContent.vue";
import CollapsibleTrigger from "../../ui/collapsible/CollapsibleTrigger.vue";

/**
 * Composed control built on the shadcn-vue `Collapsible` primitive.
 * Keeps the former native `<details>`-based API (`summary`, `open`,
 * `update:open`, `toggle`, `summaryClick`) so existing consumers do not
 * change; new code should use the Collapsible parts directly.
 */
const props = defineProps<{ summary?: string; open?: boolean }>();
const emit = defineEmits<{
  toggle: [open: boolean];
  "update:open": [open: boolean];
  summaryClick: [event: MouseEvent];
}>();

const controlled = computed(() => props.open !== undefined);

function onUpdateOpen(value: unknown) {
  const open = Boolean(value);
  emit("toggle", open);
  emit("update:open", open);
}
</script>

<template>
  <Collapsible
    v-if="controlled"
    :open="props.open"
    class="ui-disclosure"
    @update:open="onUpdateOpen"
  >
    <CollapsibleTrigger class="ui-disclosure-summary" @click="emit('summaryClick', $event)">
      <slot name="summary">{{ summary }}</slot>
    </CollapsibleTrigger>
    <CollapsibleContent class="ui-disclosure-content">
      <slot />
    </CollapsibleContent>
  </Collapsible>
  <Collapsible v-else class="ui-disclosure" @update:open="onUpdateOpen">
    <CollapsibleTrigger class="ui-disclosure-summary" @click="emit('summaryClick', $event)">
      <slot name="summary">{{ summary }}</slot>
    </CollapsibleTrigger>
    <CollapsibleContent class="ui-disclosure-content">
      <slot />
    </CollapsibleContent>
  </Collapsible>
</template>

<style scoped lang="scss">
@use "@eap/theme/scss" as theme;

.ui-disclosure-summary {
  display: flex;
  gap: 6px;
  align-items: center;
  width: 100%;
  padding: 0;
  font: inherit;
  font-weight: 600;
  color: var(--eap-text);
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: 0;
  @include theme.focus-ring(2px);
}
.ui-disclosure-content {
  overflow: hidden;
}
</style>
