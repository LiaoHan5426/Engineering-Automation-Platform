<script setup lang="ts">
import type { AriaProps } from "../../lib/aria";
import { cn } from "../../lib/utils";
import { alertVariants } from "./variants";
import type { AlertVariants } from "./variants";

const props = withDefaults(
  defineProps<
    {
      variant?: AlertVariants["variant"];
      /** Legacy Message tone, mapped onto `variant` when `variant` is unset. */
      tone?: "info" | "success" | "warning" | "danger" | "neutral";
      class?: string;
    } & /* @vue-ignore */ AriaProps
  >(),
  {},
);

function resolvedVariant(): AlertVariants["variant"] {
  if (props.variant) return props.variant;
  if (props.tone === "danger") return "destructive";
  if (props.tone === "success" || props.tone === "warning" || props.tone === "info")
    return props.tone;
  return "default";
}
</script>

<template>
  <div
    role="alert"
    :data-variant="resolvedVariant()"
    :class="cn(alertVariants({ variant: resolvedVariant() }), props.class)"
  >
    <slot />
  </div>
</template>

<style scoped lang="scss">
.ui-alert {
  position: relative;
  display: grid;
  gap: 4px;
  width: 100%;
  padding: 12px 14px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--eap-text);
  background: var(--eap-surface);
  border: 1px solid var(--eap-border);
  border-radius: var(--eap-radius);
}
.ui-alert-info {
  background: var(--eap-blue-soft);
  border-color: var(--eap-accent-border);
}
.ui-alert-success {
  border-color: var(--eap-success-border);
}
.ui-alert-warning {
  border-color: var(--eap-warning-border);
}
.ui-alert-destructive {
  color: var(--eap-danger);
  border-color: var(--eap-danger-border);
}
</style>
