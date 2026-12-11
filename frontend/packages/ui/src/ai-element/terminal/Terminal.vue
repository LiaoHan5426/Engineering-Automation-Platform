<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "../../lib/utils";
import TerminalContent from "./TerminalContent.vue";
import TerminalHeader from "./TerminalHeader.vue";

const props = withDefaults(
  defineProps<{
    content?: string;
    title?: string;
    class?: HTMLAttributes["class"];
  }>(),
  {
    title: "Terminal",
  },
);
</script>

<template>
  <section :class="cn('ai-terminal', props.class)" aria-label="终端输出">
    <slot>
      <template v-if="props.content !== undefined">
        <TerminalHeader>
          <span>{{ props.title }}</span>
        </TerminalHeader>
        <TerminalContent>{{ props.content }}</TerminalContent>
      </template>
    </slot>
  </section>
</template>

<style scoped lang="scss">
@layer components {
  .ai-terminal {
    overflow: hidden;
    font-family: ui-monospace, monospace;
    font-size: 12px;
    background: var(--eap-bg);
    border: 1px solid var(--eap-border);
    border-radius: 8px;
  }
}
</style>
