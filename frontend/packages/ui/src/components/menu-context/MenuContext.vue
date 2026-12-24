<script setup lang="ts">
import type { MenuDropdownItem } from "../menu-dropdown/types";
import ContextMenu from "../../ui/context-menu/ContextMenu.vue";
import ContextMenuContent from "../../ui/context-menu/ContextMenuContent.vue";
import ContextMenuItem from "../../ui/context-menu/ContextMenuItem.vue";
import ContextMenuLabel from "../../ui/context-menu/ContextMenuLabel.vue";
import ContextMenuSeparator from "../../ui/context-menu/ContextMenuSeparator.vue";
import ContextMenuTrigger from "../../ui/context-menu/ContextMenuTrigger.vue";

/**
 * Attribute-driven context menu: wrap any trigger element, pass `items`, receive `select(value)`.
 */
const props = defineProps<{
  items: readonly MenuDropdownItem[];
  menuLabel?: string;
}>();
const emit = defineEmits<{ select: [value: string] }>();
</script>

<template>
  <ContextMenu>
    <ContextMenuTrigger as-child>
      <slot />
    </ContextMenuTrigger>
    <ContextMenuContent>
      <ContextMenuLabel v-if="props.menuLabel">{{ props.menuLabel }}</ContextMenuLabel>
      <template v-for="item in props.items" :key="item.value">
        <ContextMenuSeparator v-if="item.separatorBefore" />
        <ContextMenuItem
          :disabled="item.disabled"
          :class="item.danger ? 'eap-menu-context-danger' : undefined"
          @select="emit('select', item.value)"
        >
          {{ item.label }}
        </ContextMenuItem>
      </template>
    </ContextMenuContent>
  </ContextMenu>
</template>

<style lang="scss">
.eap-menu-context-danger {
  color: var(--eap-danger);
}
</style>
