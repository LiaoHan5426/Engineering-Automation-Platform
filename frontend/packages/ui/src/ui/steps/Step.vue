<script setup lang="ts">
import type { Component, HTMLAttributes } from "vue";
import { computed, getCurrentInstance, inject, onBeforeUnmount, onMounted } from "vue";
import { cn } from "../../lib/utils";
import Icon from "../icon/Icon.vue";
import { STEPS_CONTEXT_KEY } from "./context";
import type { StepStatus } from "./context";

const props = defineProps<{
  title?: string;
  description?: string;
  icon?: Component | string;
  status?: StepStatus;
  class?: HTMLAttributes["class"];
}>();

const ctx = inject(STEPS_CONTEXT_KEY);
const uid = getCurrentInstance()?.uid ?? Math.floor(Math.random() * 1_000_000);

onMounted(() => {
  ctx?.registerStep(uid);
});

onBeforeUnmount(() => {
  ctx?.unregisterStep(uid);
});

const stepIndex = computed(() => {
  const list = ctx?.stepIds.value ?? [];
  const idx = list.indexOf(uid);
  return idx >= 0 ? idx : 0;
});

const isLast = computed(() => {
  const list = ctx?.stepIds.value ?? [];
  return list.length > 0 && stepIndex.value === list.length - 1;
});

const currentStatus = computed<StepStatus>(() => {
  if (props.status) return props.status;
  const active = ctx?.active.value ?? 0;
  if (stepIndex.value < active) return ctx?.finishStatus.value ?? "finish";
  if (stepIndex.value === active) return ctx?.processStatus.value ?? "process";
  return "wait";
});

const isLineCompleted = computed(() => {
  const active = ctx?.active.value ?? 0;
  return stepIndex.value < active;
});

const direction = computed(() => ctx?.direction.value ?? "horizontal");
const alignCenter = computed(() => ctx?.alignCenter.value ?? false);
const isSimple = computed(() => ctx?.simple.value ?? false);
</script>

<template>
  <div
    :data-status="currentStatus"
    :data-direction="direction"
    :data-simple="isSimple ? '' : undefined"
    :data-align-center="alignCenter ? '' : undefined"
    :data-last="isLast ? '' : undefined"
    :class="cn('ui-step', props.class)"
  >
    <template v-if="isSimple">
      <div class="ui-step-simple-inner">
        <span class="ui-step-icon" :class="{ 'is-custom': Boolean(props.icon || $slots.icon) }">
          <slot name="icon">
            <Icon v-if="props.icon" :icon="props.icon" class="ui-step-svg" />
            <Icon
              v-else-if="currentStatus === 'finish' || currentStatus === 'success'"
              icon="lucide:check"
              class="ui-step-svg"
            />
            <Icon v-else-if="currentStatus === 'error'" icon="lucide:x" class="ui-step-svg" />
            <span v-else>{{ stepIndex + 1 }}</span>
          </slot>
        </span>
        <span class="ui-step-title">
          <slot name="title">{{ props.title }}</slot>
        </span>
      </div>
      <Icon v-if="!isLast" icon="lucide:chevron-right" class="ui-step-simple-arrow" />
    </template>

    <template v-else>
      <div class="ui-step-head">
        <div class="ui-step-icon" :class="{ 'is-custom': Boolean(props.icon || $slots.icon) }">
          <slot name="icon">
            <Icon v-if="props.icon" :icon="props.icon" class="ui-step-svg" />
            <Icon
              v-else-if="currentStatus === 'finish' || currentStatus === 'success'"
              icon="lucide:check"
              class="ui-step-svg"
            />
            <Icon v-else-if="currentStatus === 'error'" icon="lucide:x" class="ui-step-svg" />
            <span v-else>{{ stepIndex + 1 }}</span>
          </slot>
        </div>
        <div v-if="!isLast" class="ui-step-line" :class="{ 'is-completed': isLineCompleted }" />
      </div>

      <div class="ui-step-main">
        <div v-if="props.title || $slots.title" class="ui-step-title">
          <slot name="title">{{ props.title }}</slot>
        </div>
        <div v-if="props.description || $slots.description" class="ui-step-description">
          <slot name="description">{{ props.description }}</slot>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped lang="scss">
.ui-step {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;

  &[data-direction="horizontal"] {
    flex-direction: column;

    &[data-last] {
      flex: 0 0 auto;
    }

    &[data-align-center] {
      flex: 1;
      align-items: center;
      text-align: center;

      .ui-step-head {
        justify-content: center;
        width: 100%;
      }

      .ui-step-line {
        position: absolute;
        top: 12px;
        right: calc(-50% + 18px);
        left: calc(50% + 18px);
      }

      .ui-step-main {
        padding-right: 12px;
        padding-left: 12px;
      }
    }
  }

  &[data-direction="vertical"] {
    flex-direction: row;
    gap: 12px;

    .ui-step-head {
      flex-direction: column;
      align-items: center;
      width: auto;
    }

    .ui-step-line {
      width: 2px;
      height: auto;
      min-height: 24px;
      margin: 6px 0;
    }

    .ui-step-main {
      padding-top: 2px;
      padding-bottom: 20px;
    }

    &[data-last] .ui-step-main {
      padding-bottom: 0;
    }
  }

  &[data-simple] {
    flex: 1;
    flex-direction: row;
    gap: 8px;
    align-items: center;
    justify-content: space-between;

    &[data-last] {
      flex: 0 0 auto;
    }
  }
}

.ui-step-simple-inner {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  min-width: 0;
}

.ui-step-simple-arrow {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  margin-right: 8px;
  color: var(--eap-muted);
}

.ui-step-head {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
}

.ui-step-icon {
  position: relative;
  z-index: 1;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  font-size: 12px;
  font-weight: 600;
  color: var(--eap-muted);
  background: var(--eap-surface);
  border: 1.5px solid var(--eap-border);
  border-radius: 50%;
  transition:
    color 0.15s ease,
    border-color 0.15s ease,
    background-color 0.15s ease;

  &.is-custom {
    width: 24px;
    height: 24px;
    background: transparent;
    border-color: transparent;
  }
}

.ui-step-svg {
  width: 14px;
  height: 14px;
}

.ui-step-line {
  flex: 1;
  height: 2px;
  margin: 0 8px;
  background: var(--eap-border);
  transition: background-color 0.15s ease;

  &.is-completed {
    background: var(--eap-accent);
  }
}

.ui-step-main {
  padding-top: 6px;
  padding-right: 16px;
}

.ui-step-title {
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--eap-muted);
}

.ui-step-description {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--eap-muted);
}

/* Status color treatments */
.ui-step[data-status="process"] {
  .ui-step-icon:not(.is-custom) {
    color: var(--eap-on-accent);
    background: var(--eap-accent);
    border-color: var(--eap-accent);
  }
  .ui-step-icon.is-custom {
    color: var(--eap-accent);
  }
  .ui-step-title {
    font-weight: 600;
    color: var(--eap-text);
  }
}

.ui-step[data-status="finish"] {
  .ui-step-icon:not(.is-custom) {
    color: var(--eap-accent);
    border-color: var(--eap-accent);
  }
  .ui-step-icon.is-custom {
    color: var(--eap-accent);
  }
  .ui-step-title {
    color: var(--eap-accent);
  }
}

.ui-step[data-status="success"] {
  .ui-step-icon:not(.is-custom) {
    color: var(--eap-success);
    border-color: var(--eap-success);
  }
  .ui-step-icon.is-custom {
    color: var(--eap-success);
  }
  .ui-step-title {
    color: var(--eap-success);
  }
}

.ui-step[data-status="error"] {
  .ui-step-icon:not(.is-custom) {
    color: var(--eap-danger);
    border-color: var(--eap-danger);
  }
  .ui-step-icon.is-custom {
    color: var(--eap-danger);
  }
  .ui-step-title,
  .ui-step-description {
    color: var(--eap-danger);
  }
}
</style>
