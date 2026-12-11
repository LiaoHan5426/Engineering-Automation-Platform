<script setup lang="ts">
import { computed, ref } from "vue";
import type { HTMLAttributes } from "vue";
import { highlightCode } from "../../lib/highlight";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    code: string;
    language?: string;
    class?: HTMLAttributes["class"];
  }>(),
  {
    language: "text",
  },
);

const copied = ref(false);
const highlightedHtml = computed(() => highlightCode(props.code));
async function copy() {
  try {
    await navigator.clipboard?.writeText(props.code);
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 1500);
  } catch {
    /* ignore */
  }
}
</script>

<template>
  <div :class="cn('ai-code-block', props.class)">
    <div class="ai-cb-head">
      <span class="ai-cb-lang">{{ language }}</span>
      <button type="button" class="ai-cb-copy" @click="copy">
        {{ copied ? "已复制" : "复制" }}
      </button>
    </div>
    <pre class="ai-cb-pre"><code v-html="highlightedHtml" /></pre>
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-code-block {
    overflow: hidden;
    font-family: ui-monospace, monospace;
    font-size: 12px;
    background: var(--eap-bg);
    border: 1px solid var(--eap-border);
    border-radius: 8px;
  }

  .ai-cb-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 5px 10px;
    font-size: 11px;
    color: var(--eap-muted);
    background: var(--eap-surface);
    border-bottom: 1px solid var(--eap-border);
  }

  .ai-cb-copy {
    padding: 2px 6px;
    font-size: 11px;
    color: var(--eap-muted);
    cursor: pointer;
    background: transparent;
    border: 1px solid var(--eap-border);
    border-radius: 4px;
  }

  .ai-cb-pre {
    max-height: 280px;
    padding: 10px 12px;
    margin: 0;
    overflow: auto;
    line-height: 1.5;
    overflow-wrap: anywhere;
    white-space: pre-wrap;

    :deep(.hl-tag) {
      color: var(--eap-success);
    }
    :deep(.hl-attr) {
      color: var(--eap-accent);
    }
    :deep(.hl-dir),
    :deep(.hl-keyword) {
      color: var(--eap-danger);
    }
    :deep(.hl-string) {
      color: var(--eap-info);
    }
    :deep(.hl-number) {
      color: var(--eap-accent);
    }
    :deep(.hl-comment),
    :deep(.hl-punct) {
      color: var(--eap-muted);
    }
  }
}
</style>
