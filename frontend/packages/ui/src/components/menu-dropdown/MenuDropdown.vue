<script setup lang="ts">
import type { MenuDropdownItem } from "./types";
import Button from "../../ui/button/Button.vue";
import DropdownMenu from "../../ui/dropdown-menu/DropdownMenu.vue";
import DropdownMenuContent from "../../ui/dropdown-menu/DropdownMenuContent.vue";
import DropdownMenuItem from "../../ui/dropdown-menu/DropdownMenuItem.vue";
import DropdownMenuLabel from "../../ui/dropdown-menu/DropdownMenuLabel.vue";
import DropdownMenuSeparator from "../../ui/dropdown-menu/DropdownMenuSeparator.vue";
import DropdownMenuTrigger from "../../ui/dropdown-menu/DropdownMenuTrigger.vue";

/**
 * Attribute-driven dropdown menu: pass `items`, receive `select(value)`.
 * Use `#trigger` to replace the default button content.
 */
const props = withDefaults(
  defineProps<{
    label: string;
    items: readonly MenuDropdownItem[];
    menuLabel?: string;
    align?: "start" | "center" | "end";
  }>(),
  { align: "start" },
);
const emit = defineEmits<{ select: [value: string] }>();
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <slot name="trigger">
        <Button variant="outline">{{ props.label }}</Button>
      </slot>
    </DropdownMenuTrigger>
    <DropdownMenuContent :align="props.align">
      <DropdownMenuLabel v-if="props.menuLabel">{{ props.menuLabel }}</DropdownMenuLabel>
      <template v-for="item in props.items" :key="item.value">
        <DropdownMenuSeparator v-if="item.separatorBefore" />
        <DropdownMenuItem
          :disabled="item.disabled"
          :class="item.danger ? 'eap-menu-dropdown-danger' : undefined"
          @select="emit('select', item.value)"
        >
          {{ item.label }}
        </DropdownMenuItem>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>
</template>

<style lang="scss">
.eap-menu-dropdown-danger {
  color: var(--eap-danger);
}
</style>
