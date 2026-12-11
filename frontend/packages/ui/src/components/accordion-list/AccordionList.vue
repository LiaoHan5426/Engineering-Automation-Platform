<script setup lang="ts">
import type { AccordionListItem } from "./types";
import Accordion from "../../ui/accordion/Accordion.vue";
import AccordionContent from "../../ui/accordion/AccordionContent.vue";
import AccordionItem from "../../ui/accordion/AccordionItem.vue";
import AccordionTrigger from "../../ui/accordion/AccordionTrigger.vue";

/**
 * Attribute-driven accordion: pass `items`; use the `item` slot for
 * rich content instead of the plain `content` text.
 */
withDefaults(
  defineProps<{
    items: readonly AccordionListItem[];
    type?: "single" | "multiple";
    collapsible?: boolean;
  }>(),
  { type: "single", collapsible: true },
);
const model = defineModel<string | string[]>();
</script>

<template>
  <Accordion v-if="model !== undefined" v-model="model" :type="type" :collapsible="collapsible">
    <AccordionItem
      v-for="item in items"
      :key="item.value"
      :value="item.value"
      :disabled="item.disabled"
    >
      <AccordionTrigger>{{ item.title }}</AccordionTrigger>
      <AccordionContent>
        <slot name="item" :item="item">{{ item.content }}</slot>
      </AccordionContent>
    </AccordionItem>
  </Accordion>
  <Accordion v-else :type="type" :collapsible="collapsible">
    <AccordionItem
      v-for="item in items"
      :key="item.value"
      :value="item.value"
      :disabled="item.disabled"
    >
      <AccordionTrigger>{{ item.title }}</AccordionTrigger>
      <AccordionContent>
        <slot name="item" :item="item">{{ item.content }}</slot>
      </AccordionContent>
    </AccordionItem>
  </Accordion>
</template>
