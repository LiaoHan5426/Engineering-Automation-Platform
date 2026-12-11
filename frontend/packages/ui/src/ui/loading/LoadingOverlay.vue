<script setup lang="ts">
import { cn } from "../../lib/utils";

const props = withDefaults(
  defineProps<{
    visible?: boolean;
    text?: string;
    background?: string;
    fullscreen?: boolean;
    customClass?: string;
  }>(),
  {
    visible: true,
    fullscreen: false,
  },
);
</script>

<template>
  <Transition name="ui-loading-fade">
    <div
      v-if="props.visible"
      role="status"
      aria-live="polite"
      :aria-label="props.text || '加载中'"
      :data-fullscreen="props.fullscreen ? '' : undefined"
      :class="cn('ui-loading-mask', props.customClass)"
      :style="props.background ? { backgroundColor: props.background } : undefined"
    >
      <div class="ui-loading-spinner">
        <svg class="ui-loading-circular" viewBox="0 0 50 50" aria-hidden="true">
          <circle class="ui-loading-path" cx="25" cy="25" r="20" fill="none" />
        </svg>
        <p v-if="props.text" class="ui-loading-text">{{ props.text }}</p>
      </div>
    </div>
  </Transition>
</template>

<style scoped lang="scss">
.ui-loading-mask {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--eap-loading-mask);
  border-radius: inherit;
  backdrop-filter: blur(1px);
  transition: opacity 0.2s ease;

  &[data-fullscreen] {
    position: fixed;
    inset: 0;
    z-index: 2000;
    border-radius: 0;
  }
}

.ui-loading-spinner {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.ui-loading-circular {
  width: 36px;
  height: 36px;
  animation: ui-loading-rotate 2s linear infinite;
}

.ui-loading-path {
  stroke: var(--eap-accent);
  stroke-width: 3;
  stroke-linecap: round;
  stroke-dasharray: 90, 150;
  stroke-dashoffset: 0;
  animation: ui-loading-dash 1.5s ease-in-out infinite;
}

.ui-loading-text {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  color: var(--eap-accent);
}

.ui-loading-fade-enter-from,
.ui-loading-fade-leave-to {
  opacity: 0;
}

@keyframes ui-loading-rotate {
  100% {
    transform: rotate(360deg);
  }
}

@keyframes ui-loading-dash {
  0% {
    stroke-dasharray: 1, 200;
    stroke-dashoffset: 0;
  }
  50% {
    stroke-dasharray: 90, 150;
    stroke-dashoffset: -40px;
  }
  100% {
    stroke-dasharray: 90, 150;
    stroke-dashoffset: -120px;
  }
}
</style>
