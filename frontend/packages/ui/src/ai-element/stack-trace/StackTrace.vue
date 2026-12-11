<script setup lang="ts">
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../../ui/collapsible";

withDefaults(
  defineProps<{
    trace: string;
    defaultOpen?: boolean;
  }>(),
  {
    defaultOpen: false,
  },
);
</script>

<template>
  <Collapsible :default-open="defaultOpen" class="ai-stack-trace">
    <CollapsibleTrigger class="ai-st-trigger">异常堆栈（点击展开）</CollapsibleTrigger>
    <CollapsibleContent>
      <pre class="ai-st-pre">{{ trace }}</pre>
    </CollapsibleContent>
  </Collapsible>
</template>

<style scoped lang="scss">
@layer components {
  .ai-stack-trace {
    overflow: hidden;
    font-family: ui-monospace, monospace;
    font-size: 11.5px;
    background: var(--eap-bg);
    border: 1px solid var(--eap-danger);
    border-radius: 8px;
  }

  .ai-st-trigger {
    width: 100%;
    padding: 7px 10px;
    font-weight: 600;
    color: var(--eap-danger);
    text-align: left;
    cursor: pointer;
    background: transparent;
    border: 0;
  }

  .ai-st-pre {
    max-height: 220px;
    padding: 8px 10px;
    margin: 0;
    overflow: auto;
    color: var(--eap-text);
    white-space: pre-wrap;
    border-top: 1px solid var(--eap-border);
  }
}
</style>
