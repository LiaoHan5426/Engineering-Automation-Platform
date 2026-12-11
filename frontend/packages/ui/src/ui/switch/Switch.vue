<script setup lang="ts">
import type { SwitchRootEmits, SwitchRootProps } from "reka-ui";
import type { Component, HTMLAttributes } from "vue";
import { computed } from "vue";
import { SwitchRoot, SwitchThumb, useForwardPropsEmits } from "reka-ui";
import { cn } from "../../lib/utils";
import Icon from "../icon/Icon.vue";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<
    SwitchRootProps & {
      class?: HTMLAttributes["class"];
      size?: "sm" | "md";
      activeText?: string;
      inactiveText?: string;
      activeIcon?: Component | string;
      inactiveIcon?: Component | string;
      inlinePrompt?: boolean;
    }
  >(),
  { size: "md", inlinePrompt: false },
);
const emits = defineEmits<SwitchRootEmits>();

const rootProps = computed(() => {
  const {
    class: _class,
    size: _size,
    activeText: _at,
    inactiveText: _it,
    activeIcon: _ai,
    inactiveIcon: _ii,
    inlinePrompt: _ip,
    ...rest
  } = props;
  return rest;
});
const forwarded = useForwardPropsEmits(rootProps, emits);

const isChecked = computed(() => Boolean(props.modelValue ?? props.defaultValue));
const hasExternalPrompt = computed(
  () =>
    !props.inlinePrompt &&
    Boolean(props.activeText || props.inactiveText || props.activeIcon || props.inactiveIcon),
);
const hasInlinePrompt = computed(
  () =>
    props.inlinePrompt &&
    Boolean(props.activeText || props.inactiveText || props.activeIcon || props.inactiveIcon),
);
</script>

<template>
  <span
    v-if="hasExternalPrompt"
    :class="cn('ui-switch-wrapper', props.class)"
    :data-disabled="props.disabled ? '' : undefined"
    :data-size="props.size"
  >
    <span
      v-if="props.inactiveIcon || props.inactiveText"
      class="ui-switch-label is-left"
      :class="{ 'is-active': !isChecked }"
    >
      <Icon v-if="props.inactiveIcon" :icon="props.inactiveIcon" class="ui-switch-label-icon" />
      <span v-if="props.inactiveText">{{ props.inactiveText }}</span>
    </span>
    <SwitchRoot v-bind="{ ...forwarded, ...$attrs }" :data-size="props.size" class="ui-switch">
      <SwitchThumb class="ui-switch-thumb" />
    </SwitchRoot>
    <span
      v-if="props.activeIcon || props.activeText"
      class="ui-switch-label is-right"
      :class="{ 'is-active': isChecked }"
    >
      <Icon v-if="props.activeIcon" :icon="props.activeIcon" class="ui-switch-label-icon" />
      <span v-if="props.activeText">{{ props.activeText }}</span>
    </span>
  </span>

  <SwitchRoot
    v-else
    v-bind="{ ...forwarded, ...$attrs }"
    :data-size="props.size"
    :data-inline-prompt="hasInlinePrompt ? '' : undefined"
    :class="cn('ui-switch', props.class)"
  >
    <span v-if="hasInlinePrompt" class="ui-switch-inner">
      <Icon
        v-if="isChecked ? props.activeIcon : props.inactiveIcon"
        :icon="isChecked ? props.activeIcon : props.inactiveIcon"
        class="ui-switch-inner-icon"
      />
      <span
        v-else-if="isChecked ? props.activeText : props.inactiveText"
        class="ui-switch-inner-text"
      >
        {{ isChecked ? props.activeText : props.inactiveText }}
      </span>
    </span>
    <SwitchThumb class="ui-switch-thumb" />
  </SwitchRoot>
</template>

<style scoped lang="scss">
@use "@eap/theme/scss" as theme;

.ui-switch-wrapper {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  vertical-align: middle;

  &[data-disabled] {
    cursor: not-allowed;
  }
}

.ui-switch-label {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  font-size: 13px;
  font-weight: 500;
  color: var(--eap-muted);
  user-select: none;
  transition: color 0.15s ease;

  &.is-active {
    color: var(--eap-accent);
  }
}

.ui-switch-label-icon {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
}

.ui-switch {
  position: relative;
  box-sizing: border-box;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  width: 40px;
  height: 22px;
  padding: 2px;
  cursor: pointer;
  background: var(--eap-soft);
  border: 1px solid var(--eap-border);
  border-radius: 999px;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;
  @include theme.focus-ring(2px);

  &[data-inline-prompt] {
    width: auto;
    min-width: 40px;
  }

  &:hover:not(:disabled, [data-state="checked"]) {
    background: var(--eap-border);
  }

  &[data-state="checked"] {
    background: var(--eap-accent);
    border-color: var(--eap-accent);
  }

  &[data-size="sm"] {
    width: 32px;
    height: 18px;

    &[data-inline-prompt] {
      width: auto;
      min-width: 32px;
    }

    .ui-switch-thumb {
      width: 12px;
      height: 12px;

      &[data-state="checked"] {
        left: calc(100% - 14px);
      }
    }

    .ui-switch-inner {
      padding: 0 5px 0 16px;
      font-size: 10px;
    }

    &[data-state="checked"] .ui-switch-inner {
      padding: 0 16px 0 5px;
    }

    .ui-switch-inner-icon {
      width: 10px;
      height: 10px;
    }
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }
}

.ui-switch-inner {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  padding: 0 6px 0 20px;
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  color: var(--eap-on-accent);
  white-space: nowrap;
  user-select: none;
  transition: padding 0.15s ease;

  [data-state="checked"] > & {
    padding: 0 20px 0 6px;
  }
}

.ui-switch-inner-icon {
  flex-shrink: 0;
  width: 12px;
  height: 12px;
}

.ui-switch-thumb {
  position: absolute;
  top: 50%;
  left: 2px;
  display: block;
  width: 16px;
  height: 16px;
  background: var(--eap-surface);
  border-radius: 50%;
  box-shadow: var(--eap-shadow-sm);
  transform: translateY(-50%);
  transition: left 0.15s ease;

  &[data-state="checked"] {
    left: calc(100% - 18px);
  }
}
</style>
