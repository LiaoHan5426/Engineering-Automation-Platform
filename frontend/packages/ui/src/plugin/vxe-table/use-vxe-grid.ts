import { defineComponent, h } from "vue";
import { VxeGridApi } from "./api";
import { initVxeTable } from "./init";
import type { VxeGridProps } from "./types";
import VxeGridView from "./use-vxe-grid.vue";

/**
 * Composable returning a pre-bound `[Grid, gridApi]` tuple, mirroring vue-vben-admin's `useVbenVxeGrid`.
 */
export function useVxeGrid<T extends Record<string, any> = any>(options: VxeGridProps<T> = {}) {
  initVxeTable();
  const api = new VxeGridApi<T>(options);

  const Grid = defineComponent({
    name: "EapVxeGrid",
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => h(VxeGridView, { ...attrs, api }, slots);
    },
  });

  return [Grid, api] as const;
}
