<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { computed, provide, ref } from "vue";
import { cn } from "../../lib/utils";
import { STEPS_CONTEXT_KEY } from "./context";
import type { StepStatus, StepsDirection } from "./context";

const props = withDefaults(
  defineProps<{
    active?: number;
    direction?: StepsDirection;
    alignCenter?: boolean;
    simple?: boolean;
    finishStatus?: StepStatus;
    processStatus?: StepStatus;
    class?: HTMLAttributes["class"];
  }>(),
  {
    active: 0,
    direction: "horizontal",
    alignCenter: false,
    simple: false,
    finishStatus: "finish",
    processStatus: "process",
  },
);

const stepIdList = ref<number[]>([]);

function registerStep(uid: number) {
  if (!stepIdList.value.includes(uid)) {
    stepIdList.value = [...stepIdList.value, uid];
  }
}

function unregisterStep(uid: number) {
  stepIdList.value = stepIdList.value.filter((id) => id !== uid);
}

provide(STEPS_CONTEXT_KEY, {
  active: computed(() => props.active),
  direction: computed(() => (props.simple ? "horizontal" : props.direction)),
  alignCenter: computed(() => props.alignCenter),
  simple: computed(() => props.simple),
  finishStatus: computed(() => props.finishStatus),
  processStatus: computed(() => props.processStatus),
  stepIds: computed(() => stepIdList.value),
  registerStep,
  unregisterStep,
});
</script>

<template>
  <div
    :data-direction="props.simple ? 'horizontal' : props.direction"
    :data-simple="props.simple ? '' : undefined"
    :data-align-center="props.alignCenter ? '' : undefined"
    :class="cn('ui-steps', props.class)"
  >
    <slot />
  </div>
</template>

<style scoped lang="scss">
.ui-steps {
  display: flex;
  width: 100%;

  &[data-direction="horizontal"] {
    flex-direction: row;
    align-items: flex-start;
  }

  &[data-direction="vertical"] {
    flex-direction: column;
  }

  &[data-simple] {
    align-items: center;
    padding: 10px 16px;
    background: var(--eap-soft, var(--eap-bg));
    border: 1px solid var(--eap-border);
    border-radius: var(--eap-radius);
  }
}
</style>
