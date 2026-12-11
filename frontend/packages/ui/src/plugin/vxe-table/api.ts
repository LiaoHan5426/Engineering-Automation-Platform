import { shallowRef } from "vue";
import type { VxeGridInstance, VxeGridProps, VxeTableGridOptions } from "./types";

function mergeOptions<T extends Record<string, any>>(
  base: VxeGridProps<T>,
  patch: Partial<VxeGridProps<T>>,
): VxeGridProps<T> {
  return {
    ...base,
    ...patch,
    gridOptions:
      base.gridOptions || patch.gridOptions
        ? { ...base.gridOptions, ...patch.gridOptions }
        : undefined,
    gridEvents:
      base.gridEvents || patch.gridEvents ? { ...base.gridEvents, ...patch.gridEvents } : undefined,
  };
}

/**
 * Imperative controller for a `useVxeGrid` instance, mirroring vue-vben-admin's `VxeGridApi`.
 */
export class VxeGridApi<T extends Record<string, any> = any> {
  public readonly state = shallowRef<VxeGridProps<T>>({});
  public grid: VxeGridInstance<T> | null = null;

  constructor(options: VxeGridProps<T> = {}) {
    this.state.value = { ...options };
  }

  public mount(instance: VxeGridInstance<T> | null) {
    this.grid = instance;
  }

  public unmount() {
    this.grid = null;
  }

  public setState(
    stateOrFn: Partial<VxeGridProps<T>> | ((prev: VxeGridProps<T>) => Partial<VxeGridProps<T>>),
  ) {
    const prev = this.state.value;
    const patch = typeof stateOrFn === "function" ? stateOrFn(prev) : stateOrFn;
    this.state.value = mergeOptions(prev, patch);
  }

  public setGridOptions(options: Partial<VxeTableGridOptions<T>>) {
    this.setState({ gridOptions: options });
  }

  public setLoading(loading: boolean) {
    this.setGridOptions({ loading });
  }

  public async query(params?: Record<string, any>) {
    return this.grid?.commitProxy("query", params);
  }

  public async reload(params?: Record<string, any>) {
    return this.grid?.commitProxy("reload", params);
  }

  public getData(): T[] {
    return this.grid?.getTableData().fullData ?? [];
  }
}
