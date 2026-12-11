<script setup lang="ts">
import type { AvatarFallbackProps } from "reka-ui";
import { AvatarFallback } from "reka-ui";

const props = defineProps<AvatarFallbackProps>();
</script>

<template>
  <AvatarFallback v-bind="props" class="ui-avatar-fallback"><slot /></AvatarFallback>
</template>

<style scoped lang="scss">
.ui-avatar-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  font-size: 13px;
  font-weight: 600;
  color: var(--eap-muted);
  background: var(--eap-soft, var(--eap-bg));
}
</style>
