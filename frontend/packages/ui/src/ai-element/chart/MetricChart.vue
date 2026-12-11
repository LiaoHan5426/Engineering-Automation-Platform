<script setup lang="ts">
import { computed } from "vue";
import type { MetricSeriesItem } from "./types";

const props = withDefaults(
  defineProps<{
    title?: string;
    series: MetricSeriesItem[];
  }>(),
  {
    title: "",
  },
);

const maxVal = computed(() => Math.max(1, ...props.series.map((item) => item.value)));
</script>

<template>
  <section class="ai-metric-chart" :aria-label="title || '指标图表'">
    <h4 v-if="title" class="ai-mc-title">{{ title }}</h4>
    <div class="ai-mc-rows">
      <div v-for="(item, idx) in series" :key="idx" class="ai-mc-row">
        <span class="ai-mc-label">{{ item.label }}</span>
        <div class="ai-mc-track">
          <div
            class="ai-mc-bar"
            :class="`tone-${item.tone || 'accent'}`"
            :style="{ width: `${Math.round((item.value / maxVal) * 100)}%` }"
          />
        </div>
        <span class="ai-mc-val">{{ item.value }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
@layer components {
  .ai-metric-chart {
    display: grid;
    gap: 8px;
    padding: 12px;
    background: var(--eap-surface);
    border: 1px solid var(--eap-border);
    border-radius: 8px;
  }

  .ai-mc-title {
    margin: 0;
    font-size: 12.5px;
    font-weight: 600;
  }

  .ai-mc-rows {
    display: grid;
    gap: 6px;
  }

  .ai-mc-row {
    display: grid;
    grid-template-columns: 72px minmax(0, 1fr) 36px;
    gap: 8px;
    align-items: center;
    font-size: 11.5px;
  }

  .ai-mc-label {
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--eap-muted);
    white-space: nowrap;
  }

  .ai-mc-track {
    height: 7px;
    overflow: hidden;
    background: var(--eap-bg);
    border-radius: 999px;
  }

  .ai-mc-bar {
    height: 100%;
    background: var(--eap-accent);
    border-radius: 999px;
  }

  .ai-mc-bar.tone-success {
    background: var(--eap-success);
  }

  .ai-mc-bar.tone-warning {
    background: var(--eap-warning);
  }

  .ai-mc-bar.tone-danger {
    background: var(--eap-danger);
  }

  .ai-mc-val {
    font-family: ui-monospace, monospace;
    text-align: right;
  }
}
</style>
