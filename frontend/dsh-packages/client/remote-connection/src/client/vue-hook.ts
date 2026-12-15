import type { Ref } from 'vue'

/**
 * ui-renderer-vue's runtime selector/resource hooks return a Vue `Ref<T>` even though
 * the shared slot contract types them as returning `T` directly.
 */
export function asRef<T>(value: T): Readonly<Ref<T>> {
  return value as unknown as Readonly<Ref<T>>
}
