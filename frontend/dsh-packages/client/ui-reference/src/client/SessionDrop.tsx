/** Composer drop targets that reference a Session row dragged from the Session list. */
import { defineComponent, h, shallowRef, watch, type PropType } from 'vue'
import type {} from '@deepseek-ai/dsh-client-ui-conversation-vue/client'
import { DropZone, ReferenceIconRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { NS } from './locales.ts'

export interface SessionDropTarget {
  readonly sessionId: SessionId
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

export interface SessionDrag {
  readonly sessionId: SessionId
  readonly targets: readonly SessionDropTarget[]
}

export interface ComposerDropInjected {
  readonly registerComposer: (card: Element, sessionId: SessionId) => () => void
}

export type ComposerDropProps = PropsRuntime<'conversation.input.overlay'> & InjectFace<ComposerDropInjected>

export const ComposerDrop = defineComponent({
  name: 'ComposerDrop',
  inheritAttrs: false,
  props: {
    sessionId: { type: String as unknown as PropType<SessionId>, required: true },
    registerComposer: { type: Function as PropType<ComposerDropInjected['registerComposer']>, required: true },
  },
  setup(props) {
    const probe = shallowRef<HTMLSpanElement | null>(null)
    watch(
      [probe, () => props.registerComposer, () => props.sessionId],
      ([el, register, sessionId], _prev, onCleanup) => {
        const card = el?.closest('[data-composer-card]')
        if (card == null) return
        onCleanup(register(card, sessionId))
      },
      { flush: 'post', immediate: true },
    )
    return () => h('span', { ref: probe, hidden: true })
  },
})

export interface SessionDropZoneInjected {
  readonly hooks: {
    readonly sessionDrag: HostObservable<SessionDrag | undefined>
  }
  readonly reference: (composer: SessionId, dragged: SessionId) => void
}

export type SessionDropZoneProps =
  PropsRuntime<'shell.overlay'> & PropsLocale<typeof NS> & InjectFace<SessionDropZoneInjected>

export const SessionDropZone = defineComponent({
  name: 'SessionDropZone',
  inheritAttrs: false,
  props: {
    useSessionDrag: { type: Function as PropType<SessionDropZoneProps['useSessionDrag']>, required: true },
    reference: { type: Function as PropType<SessionDropZoneProps['reference']>, required: true },
    t: { type: Function as PropType<SessionDropZoneProps['t']>, required: true },
    useDocumentPortal: { type: Function as PropType<SessionDropZoneProps['useDocumentPortal']>, required: true },
  },
  setup(props) {
    const Portal = props.useDocumentPortal()
    const drag = props.useSessionDrag((value) => value)
    return () => {
      if (drag.value === undefined) return null
      const active = drag.value
      return h(Portal, null, () =>
        active.targets.map((target) =>
          h(DropZone, {
            key: target.sessionId,
            rect: target,
            quiet: true,
            raised: true,
            icon: h(ReferenceIconRegular, { kind: 'session', size: 20 }),
            label: props.t('drop.reference'),
            onDrop: () => {
              props.reference(target.sessionId, active.sessionId)
            },
          }),
        ),
      )
    }
  },
})
