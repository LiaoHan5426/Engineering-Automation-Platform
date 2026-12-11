<script setup lang="ts">
import type { CSSProperties, HTMLAttributes } from "vue";
import { computed } from "vue";
import { cn } from "../../lib/utils";
import { formatStatisticValue } from "./format";

const props = withDefaults(
  defineProps<{
    value?: number | string;
    title?: string;
    prefix?: string;
    suffix?: string;
    precision?: number;
    groupSeparator?: string;
    decimalSeparator?: string;
    formatter?: (value: number | string) => string | number;
    valueStyle?: CSSProperties | string;
    class?: HTMLAttributes["class"];
  }>(),
  {
    value: 0,
    groupSeparator: ",",
    decimalSeparator: ".",
  },
);

const displayValue = computed(() =>
  formatStatisticValue(props.value, {
    precision: props.precision,
    groupSeparator: props.groupSeparator,
    decimalSeparator: props.decimalSeparator,
    formatter: props.formatter,
  }),
);
</script>

<template>
  <div :class="cn('ui-statistic', props.class)">
    <div v-if="props.title || $slots.title" class="ui-statistic-head">
      <slot name="title">{{ props.title }}</slot>
    </div>
    <div class="ui-statistic-content" :style="props.valueStyle">
      <span v-if="props.prefix || $slots.prefix" class="ui-statistic-prefix">
        <slot name="prefix">{{ props.prefix }}</slot>
      </span>
      <span class="ui-statistic-number">
        <slot>{{ displayValue }}</slot>
      </span>
      <span v-if="props.suffix || $slots.suffix" class="ui-statistic-suffix">
        <slot name="suffix">{{ props.suffix }}</slot>
      </span>
    </div>
  </div>
</template>

<style scoped lang="scss">
.ui-statistic {
  display: inline-flex;
  flex-direction: column;
  gap: 4px;
  font-variant-numeric: tabular-nums;
}

.ui-statistic-head {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  font-size: 12px;
  line-height: 1.4;
  color: var(--eap-muted);
}

.ui-statistic-content {
  display: inline-flex;
  gap: 4px;
  align-items: baseline;
  font-size: 24px;
  font-weight: 600;
  line-height: 1.25;
  color: var(--eap-text);
}

.ui-statistic-prefix,
.ui-statistic-suffix {
  display: inline-flex;
  align-items: center;
  font-size: 14px;
  font-weight: 500;
  color: var(--eap-muted);
}
</style>
