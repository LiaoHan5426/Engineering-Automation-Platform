/** The base branch listing of the worktree menu (Vue 3). */

import { defineComponent, h, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { Button, StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { NS } from './locales.ts'

/** Milliseconds a changed search text rests before the listing is read again. */
const TYPING_PAUSE_MS = 150

/** The listing of the worktree menu while the menu is shown. */
export interface BaseList<T> {
  /** Text in the search field. */
  readonly query: Ref<string>
  /** Change the search text; the listing is read again after a short pause. */
  readonly setQuery: (query: string) => void
  /** The last listing that arrived, or null before the first one. */
  readonly listing: Ref<RemoteResult<T> | null>
  /** Read the listing again, as after a failed read. */
  readonly retry: () => void
  /** Clear the search text, as when the menu closes. */
  readonly reset: () => void
}

/**
 * Read the base branches while the menu is open.
 */
export function useBaseList<T>(
  open: Ref<boolean>,
  read: (query: string, signal: AbortSignal) => Promise<RemoteResult<T>>,
): BaseList<T> {
  const query = ref('')
  const listing = ref<RemoteResult<T> | null>(null) as Ref<RemoteResult<T> | null>
  const attempt = ref(0)
  let pause: ReturnType<typeof setTimeout> | undefined
  let reading: AbortController | undefined

  const stop = () => {
    if (pause !== undefined) {
      clearTimeout(pause)
      pause = undefined
    }
    reading?.abort()
    reading = undefined
  }

  watch(
    [open, query, attempt],
    ([isOpen, q]) => {
      stop()
      if (!isOpen) return
      const controller = new AbortController()
      reading = controller
      pause = setTimeout(() => {
        void read(q, controller.signal).then((result) => {
          if (!controller.signal.aborted) listing.value = result
        })
      }, q === '' ? 0 : TYPING_PAUSE_MS)
    },
    { immediate: true },
  )

  onBeforeUnmount(stop)

  const setQuery = (next: string) => { query.value = next }
  const retry = () => { attempt.value += 1 }
  const reset = () => { query.value = '' }
  return { query, setQuery, listing, retry, reset }
}

/**
 * The status the worktree menu shows instead of its rows.
 */
export const BaseListStatus = defineComponent<{
  readonly listing: RemoteResult<unknown> | null
  readonly retry: () => void
  readonly className: string | undefined
} & PropsLocale<typeof NS>>(
  (props) => {
    return () => {
      if (props.listing === null) {
        return h('div', { class: props.className, role: 'status' }, [
          h(StateDot, { state: 'ongoing' }),
          props.t('bases.loading'),
        ])
      }
      if (props.listing.ok) {
        return h('div', { class: props.className }, props.t('bases.empty'))
      }
      return h('div', { class: props.className, role: 'status' }, [
        h('span', undefined, props.t('bases.failed')),
        h(Button, { size: 'sm', variant: 'outline', onClick: props.retry }, { default: () => props.t('bases.retry') }),
      ])
    }
  },
  {
    name: 'BaseListStatus',
    props: ['listing', 'retry', 'className', 't'],
  },
)
