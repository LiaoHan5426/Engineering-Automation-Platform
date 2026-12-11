<script setup lang="ts">
import { isString } from "@eap/utils";
import CodeBlock from "../code-block/CodeBlock.vue";

defineProps<{
  input: unknown;
}>();
</script>

<template>
  <div class="ai-tool-io">
    <span class="ai-tool-io-label">输入参数</span>
    <CodeBlock :code="isString(input) ? input : JSON.stringify(input, null, 2)" language="json" />
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-tool-io {
    display: grid;
    gap: 4px;
  }

  .ai-tool-io-label {
    font-size: 11px;
    font-weight: 600;
    color: var(--eap-muted);
  }
}
</style>
