<script setup lang="ts">
import type { TabsVariant } from "../../ui/tabs/context";
import type { TabNavItem } from "./types";
import { computed } from "vue";
import { isString } from "@eap/utils";
import Tabs from "../../ui/tabs/Tabs.vue";
import TabsList from "../../ui/tabs/TabsList.vue";
import TabsTrigger from "../../ui/tabs/TabsTrigger.vue";

/**
 * Attribute-driven tab strip composed from the Tabs primitives.
 * Panels stay with the caller (rendered via v-if/v-show on the model),
 * so pages only declare `items` instead of repeating List/Trigger parts.
 */
const props = withDefaults(
  defineProps<{
    items: readonly (string | TabNavItem)[];
    label: string;
    variant?: TabsVariant;
    class?: string;
  }>(),
  { variant: "line" },
);
const model = defineModel<string>({ default: "" });

const normalized = computed<TabNavItem[]>(() =>
  props.items.map((item) => (isString(item) ? { value: item, label: item } : item)),
);
</script>

<template>
  <Tabs v-model="model" :variant="props.variant" :class="props.class">
    <TabsList :aria-label="props.label">
      <TabsTrigger
        v-for="item in normalized"
        :key="item.value"
        :value="item.value"
        :disabled="item.disabled"
      >
        <slot :name="`tab-${item.value}`" :item="item">{{ item.label }}</slot>
      </TabsTrigger>
    </TabsList>
  </Tabs>
</template>
