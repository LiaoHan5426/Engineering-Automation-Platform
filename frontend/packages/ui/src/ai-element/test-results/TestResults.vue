<script setup lang="ts">
import Badge from "../../ui/badge/Badge.vue";

defineProps<{
  passed: number;
  failed?: number;
  skipped?: number;
  summary?: string;
}>();
</script>

<template>
  <section class="ai-test-results" aria-label="测试结果">
    <header class="ai-tr-head">
      <strong>{{ summary || "测试结果" }}</strong>
      <div class="ai-tr-badges">
        <Badge tone="success">{{ passed }} 通过</Badge>
        <Badge v-if="failed" tone="danger">{{ failed }} 失败</Badge>
        <Badge v-if="skipped" tone="neutral">{{ skipped }} 跳过</Badge>
      </div>
    </header>
    <div class="ai-tr-body">
      <slot />
    </div>
  </section>
</template>

<style scoped lang="scss">
@layer components {
  .ai-test-results {
    display: grid;
    gap: 8px;
    padding: 10px 12px;
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 8px;
  }

  .ai-tr-head {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: space-between;
    font-size: 12.5px;
  }

  .ai-tr-badges {
    display: flex;
    gap: 6px;
  }

  .ai-tr-body {
    font-size: 12px;
    color: var(--eap-muted);
  }
}
</style>
