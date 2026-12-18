import type { Ref, UnwrapRef } from 'vue'

/**
 * Normalize a selector-hook result (already a Vue `Ref<T>` at runtime) to `Readonly<Ref<UnwrapRef<T>>>`.
 */
export function asRef<T>(value: T): Readonly<Ref<UnwrapRef<T>>> {
  return value as unknown as Readonly<Ref<UnwrapRef<T>>>
}
