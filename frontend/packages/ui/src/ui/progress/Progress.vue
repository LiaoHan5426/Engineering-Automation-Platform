<script setup lang="ts">
import type { ProgressRootEmits, ProgressRootProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { ProgressIndicator, ProgressRoot } from "reka-ui";
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<ProgressRootProps & { class?: HTMLAttributes["class"]; indicatorClass?: string }>(),
  { modelValue: 0 },
);
const emits = defineEmits<ProgressRootEmits>();
const delegated = computed(() => {
  const { class: _class, indicatorClass: _indicatorClass, ...rest } = props;
  return rest;
});
const percent = computed(() => {
  const max = props.max ?? 100;
  const value = props.modelValue ?? 0;
  return max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
});
</script>

<template>
  <ProgressRoot
    v-bind="delegated"
    :class="cn('ui-progress', props.class)"
    @update:model-value="emits('update:modelValue', $event)"
  >
    <ProgressIndicator
      :class="cn('ui-progress-indicator', props.indicatorClass)"
      :style="{ transform: `translateX(-${100 - percent}%)` }"
    />
  </ProgressRoot>
</template>

<style scoped lang="scss">
.ui-progress {
  position: relative;
  width: 100%;
  height: 8px;
  overflow: hidden;
  background: var(--eap-soft, var(--eap-bg));
  border-radius: 999px;
}
.ui-progress-indicator {
  width: 100%;
  height: 100%;
  background: var(--eap-accent);
  transition: transform 0.3s ease;
}
</style>
