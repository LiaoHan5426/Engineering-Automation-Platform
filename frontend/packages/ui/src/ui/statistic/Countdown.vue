<script setup lang="ts">
import type { CSSProperties, HTMLAttributes } from "vue";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { formatCountdown } from "./format";
import Statistic from "./Statistic.vue";

const props = withDefaults(
  defineProps<{
    value: number | Date;
    title?: string;
    format?: string;
    prefix?: string;
    suffix?: string;
    valueStyle?: CSSProperties | string;
    class?: HTMLAttributes["class"];
  }>(),
  {
    format: "HH:mm:ss",
  },
);

const emits = defineEmits<{
  change: [remainingMs: number];
  finish: [];
}>();

const targetTime = computed(() =>
  props.value instanceof Date ? props.value.getTime() : Number(props.value),
);

const remaining = ref(Math.max(0, targetTime.value - Date.now()));
const finished = ref(remaining.value === 0);
let timer: ReturnType<typeof setInterval> | null = null;

function stopTimer() {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

function tick() {
  const next = Math.max(0, targetTime.value - Date.now());
  remaining.value = next;
  emits("change", next);
  if (next === 0) {
    stopTimer();
    if (!finished.value) {
      finished.value = true;
      emits("finish");
    }
  }
}

function startTimer() {
  stopTimer();
  const initial = Math.max(0, targetTime.value - Date.now());
  remaining.value = initial;
  finished.value = initial === 0;
  if (initial === 0) {
    emits("finish");
    return;
  }
  const intervalMs = props.format.includes("SSS") ? 50 : 1000;
  timer = setInterval(tick, intervalMs);
}

watch(
  () => [targetTime.value, props.format],
  () => {
    startTimer();
  },
  { immediate: true },
);

onBeforeUnmount(stopTimer);

const formattedValue = computed(() => formatCountdown(remaining.value, props.format));
</script>

<template>
  <Statistic
    :value="formattedValue"
    :title="props.title"
    :prefix="props.prefix"
    :suffix="props.suffix"
    :value-style="props.valueStyle"
    :class="props.class"
  >
    <template v-if="$slots.title" #title><slot name="title" /></template>
    <template v-if="$slots.prefix" #prefix><slot name="prefix" /></template>
    <template v-if="$slots.suffix" #suffix><slot name="suffix" /></template>
  </Statistic>
</template>
