<script setup lang="ts">
import { provide, ref, watch } from "vue";
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";
import { fileTreeKey } from "./context";

const props = withDefaults(
  defineProps<{
    selectedPath?: string;
    class?: HTMLAttributes["class"];
  }>(),
  {
    selectedPath: "",
  },
);

const emit = defineEmits<{ "update:selectedPath": [path: string]; select: [path: string] }>();
const selected = ref(props.selectedPath);

watch(
  () => props.selectedPath,
  (val) => {
    selected.value = val;
  },
);

function select(path: string) {
  selected.value = path;
  emit("update:selectedPath", path);
  emit("select", path);
}

provide(fileTreeKey, { selectedPath: selected, select });
</script>

<template>
  <div :class="cn('ai-file-tree-root', props.class)" role="tree">
    <slot />
  </div>
</template>

<style scoped lang="scss">
@layer components {
  .ai-file-tree-root {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-family: ui-monospace, monospace;
    font-size: 12px;
  }
}
</style>
