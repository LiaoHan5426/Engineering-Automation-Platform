/**
 * The read-aloud control in an assistant message's action row.
 */
import { defineComponent, h } from 'vue'
import type { PropType } from 'vue'
import type { MessageId } from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-ui-chat-vue/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ReadAloudStatus } from '@deepseek-ai/dsh-read-aloud/types'
import type {} from '@deepseek-ai/dsh-read-aloud/remote'
import type { NS } from './locales.ts'
import { ReadControl } from './ReadControl.tsx'
import type { ReaderState } from './reader.ts'

/** Entry-injected reading state and the one verb of the control. */
export interface ReadAloudActionInjected {
  hooks: {
    reader: HostObservable<ReaderState>
    readAloudStatus: HostObservable<ReadAloudStatus>
  }
  /**
   * Start or stop reading one message of the entry's Session.
   */
  toggle: (messageId: MessageId) => void
}

/** Full props of one message's read-aloud control. */
export type ReadAloudActionProps = PropsRuntime<'conversation.chat.assistant-actions'>
  & InjectFace<ReadAloudActionInjected> & PropsLocale<typeof NS>

/**
 * One message's control.
 */
export const ReadAloudAction = defineComponent({
  name: 'ReadAloudAction',
  props: {
    sessionId: { type: String as PropType<ReadAloudActionProps['sessionId']>, required: true },
    messageId: { type: String as PropType<ReadAloudActionProps['messageId']>, required: true },
    toggle: { type: Function as PropType<ReadAloudActionProps['toggle']>, required: true },
    useReader: { type: Function as PropType<ReadAloudActionProps['useReader']>, required: true },
    useReadAloudStatus: { type: Function as PropType<ReadAloudActionProps['useReadAloudStatus']>, required: true },
    useAccess: { type: Function as PropType<ReadAloudActionProps['useAccess']>, required: true },
    t: { type: Function as PropType<ReadAloudActionProps['t']>, required: true },
  },
  setup(props) {
    const allowed = props.useAccess('readAloud/synthesize')
    const ready = props.useReadAloudStatus(status => status.state === 'ready')
    const phase = props.useReader(({ reading }) =>
      reading?.sessionId === props.sessionId && reading.messageId === props.messageId ? reading.phase : undefined,
    )
    const onToggle = (): void => { props.toggle(props.messageId) }

    return () => {
      if (!allowed.value || (!ready.value && phase.value === undefined)) return null
      return h(ReadControl, {
        phase: phase.value,
        idleLabel: props.t('read'),
        busyLabel: props.t('stop'),
        onToggle,
      })
    }
  },
})
