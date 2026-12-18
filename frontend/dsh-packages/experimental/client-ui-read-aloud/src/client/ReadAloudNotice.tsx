/**
 * The Session's read-aloud notice, shown as a toast over the composer, and the Session's exit.
 */
import { defineComponent, Fragment, h, onBeforeUnmount, ref } from 'vue'
import type { PropType } from 'vue'
import type {} from '@deepseek-ai/dsh-client-ui-conversation-vue/client'
import { IconWarningOutlineRegular, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { NS } from './locales.ts'
import type { ReaderState } from './reader.ts'

/** Entry-injected reading state and the Session-bound verbs of the notice. */
export interface ReadAloudNoticeInjected {
  hooks: {
    reader: HostObservable<ReaderState>
  }
  /** Stop and forget everything read-aloud holds for this entry's Session. */
  leave: () => void
  /** Retire the notice the toast finished showing. */
  dismissNotice: (seq: number) => void
}

/** Full props of the Session's notice entry. */
export type ReadAloudNoticeProps = PropsRuntime<'conversation.input.overlay'> & InjectFace<ReadAloudNoticeInjected> & PropsLocale<typeof NS>

/** A notice names what to do next, so it stays longer than the default three seconds. */
const HOLD_MS = 6000

/**
 * Render the latest notice of this Session.
 */
export const ReadAloudNotice = defineComponent({
  name: 'ReadAloudNotice',
  props: {
    sessionId: { type: String as PropType<ReadAloudNoticeProps['sessionId']>, required: true },
    useReader: { type: Function as PropType<ReadAloudNoticeProps['useReader']>, required: true },
    leave: { type: Function as PropType<ReadAloudNoticeProps['leave']>, required: true },
    dismissNotice: { type: Function as PropType<ReadAloudNoticeProps['dismissNotice']>, required: true },
    t: { type: Function as PropType<ReadAloudNoticeProps['t']>, required: true },
  },
  setup(props) {
    const notice = props.useReader(state => state.notice?.sessionId === props.sessionId ? state.notice : null)
    const card = ref<HTMLElement | null>(null)
    const probe = (node: unknown): void => {
      card.value = node instanceof HTMLElement ? node.closest<HTMLElement>('[data-composer-card]') : null
    }
    onBeforeUnmount(() => {
      props.leave()
    })

    return () => {
      const current = notice.value
      return h(Fragment, null, [
        h('span', { ref: probe, hidden: true }),
        current !== null
          ? h(Toast, {
            key: current.seq,
            text: props.t(`notice.${current.kind}`),
            icon: h(IconWarningOutlineRegular),
            anchor: card.value,
            holdMs: HOLD_MS,
            onDone: () => { props.dismissNotice(current.seq) },
          })
          : null,
      ])
    }
  },
})
