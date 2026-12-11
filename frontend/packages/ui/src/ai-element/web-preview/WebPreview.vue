<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { ref } from "vue";
import { cn } from "../../lib/utils";
import CodeBlock from "../code-block/CodeBlock.vue";

const props = withDefaults(
  defineProps<{
    html: string;
    title?: string;
    height?: number | string;
    defaultMode?: "preview" | "code";
    sandbox?: string;
    class?: HTMLAttributes["class"];
  }>(),
  {
    title: "HTML 预览",
    height: 240,
    defaultMode: "preview",
    sandbox: "allow-scripts",
  },
);

const mode = ref<"preview" | "code">(props.defaultMode);
const copied = ref(false);

async function copyHtml() {
  if (typeof navigator !== "undefined" && navigator.clipboard) {
    await navigator.clipboard.writeText(props.html);
  }
  copied.value = true;
  setTimeout(() => {
    copied.value = false;
  }, 1500);
}
</script>

<template>
  <section :class="cn('ai-web-preview', props.class)" :aria-label="props.title">
    <header class="ai-web-preview-head">
      <span class="ai-web-preview-title">{{ props.title }}</span>
      <div class="ai-web-preview-actions">
        <div class="ai-web-preview-tabs" role="tablist" aria-label="预览模式">
          <button
            type="button"
            role="tab"
            :aria-selected="mode === 'preview'"
            class="ai-web-preview-tab"
            :class="{ 'is-active': mode === 'preview' }"
            @click="mode = 'preview'"
          >
            预览
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="mode === 'code'"
            class="ai-web-preview-tab"
            :class="{ 'is-active': mode === 'code' }"
            @click="mode = 'code'"
          >
            源码
          </button>
        </div>
        <button type="button" class="ai-web-preview-copy" @click="copyHtml">
          {{ copied ? "已复制" : "复制" }}
        </button>
      </div>
    </header>

    <div v-if="mode === 'preview'" class="ai-web-preview-body">
      <iframe
        class="ai-web-preview-frame"
        :title="props.title"
        :srcdoc="props.html"
        :sandbox="props.sandbox"
        :style="{ height: typeof props.height === 'number' ? `${props.height}px` : props.height }"
      />
    </div>
    <div v-else class="ai-web-preview-code">
      <CodeBlock :code="props.html" language="html" />
    </div>
  </section>
</template>

<style scoped lang="scss">
@layer components {
  .ai-web-preview {
    overflow: hidden;
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 8px;
  }

  .ai-web-preview-head {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    padding: 6px 10px;
    background: var(--eap-soft, var(--eap-bg));
    border-bottom: 1px solid var(--eap-border);
  }

  .ai-web-preview-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--eap-text);
  }

  .ai-web-preview-actions {
    display: inline-flex;
    gap: 8px;
    align-items: center;
  }

  .ai-web-preview-tabs {
    display: inline-flex;
    gap: 2px;
    padding: 2px;
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 6px;
  }

  .ai-web-preview-tab {
    padding: 2px 8px;
    font-size: 11px;
    font-weight: 500;
    color: var(--eap-muted);
    cursor: pointer;
    background: transparent;
    border: 0;
    border-radius: 4px;

    &.is-active {
      color: var(--eap-text);
      background: var(--eap-soft, var(--eap-bg));
    }
  }

  .ai-web-preview-copy {
    padding: 3px 8px;
    font-size: 11px;
    color: var(--eap-muted);
    cursor: pointer;
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 5px;

    &:hover {
      color: var(--eap-text);
    }
  }

  .ai-web-preview-body {
    background: var(--eap-surface);
  }

  .ai-web-preview-frame {
    display: block;
    width: 100%;
    border: 0;
  }

  .ai-web-preview-code :deep(.ai-code) {
    border: 0;
    border-radius: 0;
  }
}
</style>
