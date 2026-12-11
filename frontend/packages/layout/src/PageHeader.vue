<script setup lang="ts">
defineProps<{ title: string; description?: string; eyebrow?: string }>();
</script>
<template>
  <header class="page-header">
    <div class="page-header__text">
      <div v-if="eyebrow" class="page-header__eyebrow">{{ eyebrow }}</div>
      <h1>{{ title }}</h1>
      <p v-if="description">{{ description }}</p>
    </div>
    <div v-if="$slots.actions" class="page-header__actions"><slot name="actions" /></div>
  </header>
</template>
<style scoped lang="scss">
@layer components {
  .page-header {
    display: flex;
    gap: 20px;
    align-items: flex-start;
    justify-content: space-between;
    min-width: 0;
    margin-bottom: 24px;
  }
  [class~="page-header__text"] {
    min-width: 0;
  }
  .page-header h1 {
    margin: 0;
    font-size: 26px;
    overflow-wrap: anywhere;
  }
  .page-header p {
    max-width: 80ch;
    margin: 8px 0 0;
    font-size: 13px;
    line-height: 1.85;
    color: var(--eap-muted);
  }
  [class~="page-header__eyebrow"] {
    margin-bottom: 8px;
    font-size: 11px;
    color: var(--eap-muted);
  }
  [class~="page-header__actions"] {
    display: flex;
    flex-shrink: 0;
    flex-wrap: wrap;
    gap: 8px;
    max-width: 100%;
  }
  @media (width <= 760px) {
    .page-header {
      flex-wrap: wrap;
      gap: 14px;
    }
    [class~="page-header__text"] {
      flex-basis: 100%;
    }
    .page-header h1 {
      font-size: 22px;
    }
  }
}
</style>
