<script setup lang="ts">
import { provide, useId } from "vue";
import { FORM_ITEM_INJECTION_KEY } from "./injectionKeys";

const props = withDefaults(defineProps<{ inline?: boolean }>(), { inline: false });
provide(FORM_ITEM_INJECTION_KEY, useId());
</script>
<template>
  <div class="form-item" :class="{ 'form-item-inline': props.inline }" data-slot="form-item">
    <slot />
  </div>
</template>
<style scoped lang="scss">
@layer components {
  .form-item {
    display: grid;
    gap: 8px;
    margin: 12px 0;
  }

  .form-item-inline {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 10px;
    align-items: center;

    :deep([data-slot="form-description"]),
    :deep([data-slot="form-message"]) {
      flex-basis: 100%;
    }
  }
}
</style>
