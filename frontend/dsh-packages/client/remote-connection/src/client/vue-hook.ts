import type { Ref, UnwrapRef } from 'vue'

/**
 * ui-renderer-vue's runtime selector/resource hooks return a Vue `ShallowRef<T>`.
 * Unwrap so callers always get `Readonly<Ref<UnwrapRef<T>>>` without double-wrapping.
 */
export function asRef<T>(value: T): Readonly<Ref<UnwrapRef<T>>> {
  return value as unknown as Readonly<Ref<UnwrapRef<T>>>
}
