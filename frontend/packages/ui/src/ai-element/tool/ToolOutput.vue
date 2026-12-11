<script setup lang="ts">
import { isString } from "@eap/utils";
import CodeBlock from "../code-block/CodeBlock.vue";

defineProps<{
  output?: unknown;
  errorText?: string;
}>();
</script>

<template>
  <div class="ai-tool-io">
    <span class="ai-tool-io-label">{{ errorText ? "错误信息" : "输出结果" }}</span>
    <p v-if="errorText" class="ai-tool-err" role="alert">{{ errorText }}</p>
    <CodeBlock
      v-else-if="output !== undefined"
      :code="isString(output) ? output : JSON.stringify(output, null, 2)"
      language="json"
    />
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

  .ai-tool-err {
    padding: 8px 10px;
    margin: 0;
    font-size: 12px;
    color: var(--eap-danger);
    background: var(--eap-bg);
    border-radius: 6px;
  }
}
</style>
