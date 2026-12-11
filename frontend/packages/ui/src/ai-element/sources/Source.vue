<script setup lang="ts">
defineProps<{
  href?: string;
  title: string;
}>();
</script>

<template>
  <a v-if="href" :href="href" target="_blank" rel="noreferrer" class="ai-source-link">
    <slot>{{ title }}</slot>
  </a>
  <span v-else class="ai-source-link">
    <slot>{{ title }}</slot>
  </span>
</template>

<style scoped lang="scss">
@layer components {
  .ai-source-link {
    font-size: 12px;
    color: var(--eap-accent);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
}
</style>
