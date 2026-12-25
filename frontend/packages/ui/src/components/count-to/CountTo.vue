<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { TransitionPresets, useTransition } from "@vueuse/core";

const props = withDefaults(
  defineProps<{
    startVal?: number;
    endVal: number;
    duration?: number;
    decimals?: number;
    prefix?: string;
    suffix?: string;
    separator?: string;
  }>(),
  {
    startVal: 0,
    duration: 1200,
    decimals: 0,
    prefix: "",
    suffix: "",
    separator: ",",
  },
);

const source = ref(props.startVal);
const output = useTransition(source, {
  duration: computed(() => props.duration),
  transition: TransitionPresets.easeOutCubic,
});

watch(
  () => props.endVal,
  (val) => {
    source.value = val;
  },
  { immediate: true },
);

const formatted = computed(() => {
  const fixed = output.value.toFixed(props.decimals);
  if (!props.separator) return `${props.prefix}${fixed}${props.suffix}`;
  const [intPart = "0", decPart] = fixed.split(".");
  const withSep = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, props.separator);
  return `${props.prefix}${decPart !== undefined ? `${withSep}.${decPart}` : withSep}${props.suffix}`;
});
</script>

<template>
  <span class="eap-count-to">{{ formatted }}</span>
</template>
