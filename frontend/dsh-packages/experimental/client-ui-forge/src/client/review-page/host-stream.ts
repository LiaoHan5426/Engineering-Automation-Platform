/** A composable that reads one Host stream, reopening it when its key or attempt changes. */
import { computed, ref, watch } from 'vue'
import type { ComputedRef } from 'vue'
import { remoteErrorOf } from '@deepseek-ai/dsh-typert-protocol'
import type { HostStream } from '../source.ts'

export interface StreamRead<F> {
  readonly frame: ComputedRef<F | undefined>
  readonly stopped: ComputedRef<{ readonly code: string; readonly message: string } | null>
  readonly retry: () => void
}

const ENDED = { code: 'ended', message: '' } as const

/**
 * Read a Host stream while `key()` is not null, keeping its latest frame.
 */
export function useHostStream<F>(
  open: (key: string, signal: AbortSignal) => HostStream<F>,
  key: () => string | null,
  subscribeReset: (listener: () => void) => () => void,
): StreamRead<F> {
  const attempt = ref(0)
  const read = ref<{ readonly key: string; readonly frame: F | undefined; readonly stopped: { readonly code: string; readonly message: string } | null } | null>(null)
  const retry = (): void => { attempt.value += 1 }

  watch(
    () => subscribeReset,
    (sub, _prev, onCleanup) => {
      onCleanup(sub(retry))
    },
    { immediate: true },
  )

  watch(
    [key, attempt],
    ([currentKey], _prev, onCleanup) => {
      if (currentKey === null) return
      const controller = new AbortController()
      const stream = open(currentKey, controller.signal)
      const show = (stopped: { readonly code: string; readonly message: string } | null): void => {
        read.value = {
          key: currentKey,
          frame: read.value?.key === currentKey ? read.value.frame : undefined,
          stopped,
        }
      }
      show(null)
      void (async () => {
        try {
          for await (const frame of stream) {
            if (controller.signal.aborted) return
            read.value = { key: currentKey, frame, stopped: null }
          }
          if (controller.signal.aborted) return
          show(ENDED)
        } catch (error) {
          if (controller.signal.aborted) return
          const failure = remoteErrorOf(error)
          show({ code: failure?.code ?? 'ended', message: failure?.message ?? (error instanceof Error ? error.message : String(error)) })
        }
      })()
      onCleanup(() => {
        controller.abort()
        stream.dispose()
      })
    },
    { immediate: true },
  )

  const current = computed(() => {
    const k = key()
    return read.value !== null && read.value.key === k ? read.value : null
  })
  const frame = computed(() => current.value?.frame as F | undefined)
  const stopped = computed(() => current.value?.stopped ?? null)
  return { frame, stopped, retry }
}
