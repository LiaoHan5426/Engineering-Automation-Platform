<script setup lang="ts">
import { Popover, PopoverContent, PopoverTrigger } from "../../ui/popover";

defineProps<{
  label: string;
  source?: string;
}>();
</script>

<template>
  <span class="ai-inline-citation">
    <slot />
    <Popover>
      <PopoverTrigger class="ai-citation-badge">{{ label }}</PopoverTrigger>
      <PopoverContent side="top" align="start" class="w-[260px]">
        <div class="ai-citation-body">
          <slot name="card">
            <strong>{{ label }}</strong>
            <p v-if="source" class="ai-citation-src">{{ source }}</p>
          </slot>
        </div>
      </PopoverContent>
    </Popover>
  </span>
</template>

<style scoped lang="scss">
@layer components {
  .ai-inline-citation {
    display: inline-flex;
    gap: 4px;
    align-items: baseline;
  }

  .ai-citation-badge {
    padding: 0 5px;
    font-size: 11px;
    color: var(--eap-accent);
    cursor: pointer;
    background: var(--eap-blue-soft);
    border: 0;
    border-radius: 4px;
  }

  .ai-citation-body {
    display: grid;
    gap: 4px;
    font-size: 12px;
  }

  .ai-citation-src {
    margin: 0;
    color: var(--eap-muted);
  }
}
</style>
