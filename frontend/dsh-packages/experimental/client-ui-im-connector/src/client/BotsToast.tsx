/**
 * Transient outcome notices of the IM bots page.
 */
import { defineComponent, h } from 'vue'
import type { PropType } from 'vue'
import { IconWarningOutlineRegular, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createSnapshotStore, type SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout-vue/client'
import type { FailureKey } from './copy.ts'
import type { NS } from './locales.ts'

/** One reported outcome; `seq` keys the banner so a repeated outcome restarts it. */
export type BotToast =
  | { readonly kind: 'saved' | 'secretReplaced' | 'removed'; readonly seq: number }
  | { readonly kind: 'saveFailed' | 'secretFailed' | 'removeFailed' | 'switchFailed'; readonly reason: FailureKey; readonly seq: number }

/** An outcome as a reporter states it, before it receives its sequence number. */
export type BotToastReport =
  | { readonly kind: 'saved' | 'secretReplaced' | 'removed' }
  | { readonly kind: 'saveFailed' | 'secretFailed' | 'removeFailed' | 'switchFailed'; readonly reason: FailureKey }

/** Store the page actions report into and the overlay entry reads. */
export interface BotToastSource {
  readonly store: SnapshotStore<BotToast | null>
  readonly report: (report: BotToastReport) => void
  readonly dismiss: () => void
}

/**
 * Create the one outcome store the overlay entry shows.
 */
export function createBotToastSource(): BotToastSource {
  const store = createSnapshotStore<BotToast | null>(null)
  let seq = 0
  return {
    store,
    report: (report) => { seq += 1; store.set({ ...report, seq }) },
    dismiss: () => { store.set(null) },
  }
}

/** What the overlay entry's registration supplies. */
export interface BotsToastInjected {
  readonly hooks: { readonly toast: HostObservable<BotToast | null> }
  readonly dismiss: () => void
}

const FAILURE_TEXT = {
  saveFailed: 'toastSaveFailed', secretFailed: 'toastSecretFailed', removeFailed: 'toastRemoveFailed', switchFailed: 'toastSwitchFailed',
} as const

/** Props of the `shell.overlay` entry. */
export type BotsToastProps = PropsRuntime<'shell.overlay'> & PropsLocale<typeof NS> & InjectFace<BotsToastInjected>

/**
 * Render the shown outcome: a success banner, a warning banner naming why the action failed, or nothing.
 */
export const BotsToast = defineComponent({
  name: 'BotsToast',
  props: {
    useToast: { type: Function as PropType<BotsToastProps['useToast']>, required: true },
    dismiss: { type: Function as PropType<BotsToastProps['dismiss']>, required: true },
    t: { type: Function as PropType<BotsToastProps['t']>, required: true },
  },
  setup(props) {
    const toast = props.useToast(current => current)

    return () => {
      const current = toast.value
      if (current === null) return null
      const key = `im-bots-toast-${String(current.seq)}`
      switch (current.kind) {
        case 'saved': return h(Toast, { key, text: props.t('toastSaved'), tone: 'success', onDone: props.dismiss })
        case 'secretReplaced': return h(Toast, { key, text: props.t('toastSecretReplaced'), tone: 'success', onDone: props.dismiss })
        case 'removed': return h(Toast, { key, text: props.t('toastRemoved'), tone: 'success', onDone: props.dismiss })
        case 'saveFailed':
        case 'secretFailed':
        case 'removeFailed':
        case 'switchFailed': {
          const text = FAILURE_TEXT[current.kind]
          return h(Toast, {
            key,
            text: props.t(text, { reason: props.t(current.reason) }),
            icon: h(IconWarningOutlineRegular),
            holdMs: 5000,
            onDone: props.dismiss,
          })
        }
      }
    }
  },
})
