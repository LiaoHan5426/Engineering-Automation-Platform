<script setup lang="ts">
import type { SliderRootEmits, SliderRootProps } from "reka-ui";
import type { HTMLAttributes } from "vue";
import { computed } from "vue";
import { SliderRange, SliderRoot, SliderThumb, SliderTrack, useForwardPropsEmits } from "reka-ui";
import { cn } from "../../lib/utils";

const props = defineProps<SliderRootProps & { class?: HTMLAttributes["class"] }>();
const emits = defineEmits<SliderRootEmits>();
const delegated = computed(() => {
  const { class: _class, ...rest } = props;
  return rest;
});
const forwarded = useForwardPropsEmits(delegated, emits);
const thumbs = computed(() => props.modelValue ?? props.defaultValue ?? [0]);
</script>

<template>
  <SliderRoot v-bind="forwarded" :class="cn('ui-slider', props.class)">
    <SliderTrack class="ui-slider-track">
      <SliderRange class="ui-slider-range" />
    </SliderTrack>
    <SliderThumb
      v-for="(_, index) in thumbs"
      :key="index"
      class="ui-slider-thumb"
      :aria-label="`值 ${index + 1}`"
    />
  </SliderRoot>
</template>

<style scoped lang="scss">
@use "@eap/theme/scss" as theme;

.ui-slider {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 20px;
  touch-action: none;
  user-select: none;
}
.ui-slider-track {
  position: relative;
  flex: 1;
  height: 6px;
  background: var(--eap-soft, var(--eap-bg));
  border-radius: 999px;
}
.ui-slider-range {
  position: absolute;
  height: 100%;
  background: var(--eap-accent);
  border-radius: 999px;
}
.ui-slider-thumb {
  display: block;
  width: 18px;
  height: 18px;
  cursor: pointer;
  background: var(--eap-surface);
  border: 2px solid var(--eap-accent);
  border-radius: 50%;
  box-shadow: var(--eap-shadow-sm);
  @include theme.focus-ring(2px);
}
</style>
