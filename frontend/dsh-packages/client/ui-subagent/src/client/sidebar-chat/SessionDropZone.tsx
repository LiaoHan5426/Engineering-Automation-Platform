import { defineComponent, h, type PropType } from 'vue'
import { DropZone, IconPanelLeftOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { PaneId } from '@deepseek-ai/dsh-client-ui-sidebar-right-vue/client'
import type { NS } from '../locales.ts'
import css from './SessionDropZone.module.css'

export const SESSION_DRAG_TYPE = 'application/x-dsh-session'

export interface SessionDropTarget {
  readonly paneId?: PaneId
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

export interface SessionDrag {
  readonly sessionId: SessionId
  readonly targets: readonly SessionDropTarget[]
}

export interface SessionDropZoneInjected {
  readonly hooks: {
    readonly sessionDrag: HostObservable<SessionDrag | undefined>
  }
  readonly openAside: (sessionId: SessionId, paneId?: PaneId) => void
}

export type SessionDropZoneProps =
  PropsRuntime<'shell.overlay'> & PropsLocale<typeof NS> & InjectFace<SessionDropZoneInjected>

export const SessionDropZone = defineComponent({
  name: 'SessionDropZone',
  inheritAttrs: false,
  props: {
    useSessionDrag: { type: Function as PropType<SessionDropZoneProps['useSessionDrag']>, required: true },
    openAside: { type: Function as PropType<SessionDropZoneProps['openAside']>, required: true },
    t: { type: Function as PropType<SessionDropZoneProps['t']>, required: true },
    useDocumentPortal: { type: Function as PropType<SessionDropZoneProps['useDocumentPortal']>, required: true },
  },
  setup(props) {
    const Portal = props.useDocumentPortal()
    const drag = props.useSessionDrag((value) => value)
    return () => {
      if (drag.value === undefined) return null
      const { sessionId, targets } = drag.value
      return h(Portal, null, () =>
        targets.map((target) =>
          h(DropZone, {
            key: `${sessionId}:${target.paneId ?? ''}`,
            rect: target,
            quiet: targets.length > 1,
            icon: h(IconPanelLeftOutlineRegular, { className: css.icon, 'aria-hidden': 'true' }),
            label: props.t('open.sidebar'),
            onDrop: () => {
              props.openAside(sessionId, target.paneId)
            },
          }),
        ),
      )
    }
  },
})
