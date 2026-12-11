<script setup lang="ts">
import { computed } from "vue";
import type { AriaProps } from "../../lib/aria";
import { cn } from "../../lib/utils";
import { badgeVariants } from "./variants";
import type { BadgeVariants } from "./variants";

const props = withDefaults(
  defineProps<
    {
      /** shadcn-vue variant; takes precedence over the legacy `tone`. */
      variant?: BadgeVariants["variant"];
      /** @deprecated Use `variant` instead. Kept for existing consumers. */
      tone?: "neutral" | "accent" | "success" | "warning" | "danger" | "info";
      dot?: boolean;
      class?: string;
    } & /* @vue-ignore */ AriaProps
  >(),
  { dot: false },
);

const toneVariant = computed<BadgeVariants["variant"]>(() => {
  if (props.variant) return props.variant;
  switch (props.tone) {
    case "accent":
      return "default";
    case "danger":
      return "destructive";
    case "neutral":
      return "neutral";
    case "success":
    case "warning":
    case "info":
      return props.tone;
    default:
      return "default";
  }
});
</script>
<template>
  <span :class="cn(badgeVariants({ variant: toneVariant }), props.class)"
    ><i v-if="dot" class="badge-dot" aria-hidden="true" /><slot
  /></span>
</template>
<style scoped lang="scss">
@layer components {
  .badge {
    display: inline-flex;
    gap: 5px;
    align-items: center;
    padding: 2px 8px;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.6;
    color: var(--eap-text);
    white-space: nowrap;
    background: var(--eap-soft, var(--eap-bg));
    border: 1px solid transparent;
    border-radius: var(--eap-control-radius);
  }
  .badge-dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    background: currentcolor;
    border-radius: 50%;
  }
  .badge-accent,
  .badge-info {
    color: var(--eap-accent);
    background: var(--eap-blue-soft);
  }
  .badge-success {
    color: var(--eap-success);
    background: var(--eap-success-soft);
  }
  .badge-warning {
    color: var(--eap-warning);
    background: var(--eap-warning-soft);
  }
  .badge-danger {
    color: var(--eap-danger);
    background: var(--eap-danger-soft);
  }

  /* Equivalent of the former Tag style, for plain status labels. */
  .badge-outline {
    font-weight: 400;
    color: var(--eap-muted);
    background: var(--eap-surface);
    border-color: var(--eap-border);
  }
  .badge-neutral {
    color: var(--eap-text);
    background: var(--eap-soft, var(--eap-bg));
  }
}
</style>
