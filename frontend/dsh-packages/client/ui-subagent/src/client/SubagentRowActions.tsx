import { defineComponent, h, type PropType } from 'vue'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SubagentAddress } from '@deepseek-ai/dsh-subagent/client'
import { IconChevronRightOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-session-panel-vue/client'
import { describeCatalogEntry } from './SubagentCatalog.tsx'
import type { NS } from './locales.ts'

export type SubagentRowActionsInjected = {
  readonly openChildAside: (address: SubagentAddress) => void
}

export type SubagentRowActionsProps =
  PropsRuntime<'conversation.session.panel.activity.item.actions'> &
  InjectFace<SubagentRowActionsInjected> &
  PropsLocale<typeof NS>

interface RowTarget {
  readonly address: SubagentAddress
  readonly label: string
}

function rowTarget(state: SessionListState, itemId: string, t: TranslateNS<typeof NS>): RowTarget | undefined {
  for (const [parentId, snapshot] of Object.entries(state.projectionsBySession)) {
    const entry = snapshot.values.subagentCatalog?.find((candidate) => candidate.id === itemId)
    if (entry === undefined) continue
    if (entry.mode === 'external') return undefined
    return {
      address: { parentSessionId: parentId as SessionId, childSessionId: entry.id, mode: entry.mode },
      label: describeCatalogEntry(entry, state.byId[entry.id], t).primaryLabel,
    }
  }
  return undefined
}

function sameTarget(left: RowTarget | undefined, right: RowTarget | undefined): boolean {
  if (left === undefined || right === undefined) return left === right
  return (
    left.label === right.label &&
    left.address.parentSessionId === right.address.parentSessionId &&
    left.address.childSessionId === right.address.childSessionId &&
    left.address.mode === right.address.mode
  )
}

export const SubagentRowActions = defineComponent({
  name: 'SubagentRowActions',
  inheritAttrs: false,
  props: {
    itemId: { type: String, required: true },
    dismissOverlay: { type: Function as PropType<() => void>, required: true },
    useSessions: { type: Function as PropType<SubagentRowActionsProps['useSessions']>, required: true },
    openChildAside: { type: Function as PropType<SubagentRowActionsInjected['openChildAside']>, required: true },
    t: { type: Function as PropType<SubagentRowActionsProps['t']>, required: true },
  },
  setup(props) {
    const target = props.useSessions((state) => rowTarget(state, props.itemId, props.t), sameTarget)
    return () => {
      if (target.value === undefined) return null
      const resolved = target.value
      return h(
        Tooltip,
        { label: props.t('open.sidebar'), delayMs: 500, side: 'bottom', align: 'end', portal: true },
        {
          default: () =>
            h(
              'button',
              {
                type: 'button',
                'aria-label': props.t('open.sidebar.aria', { label: resolved.label }),
                'data-subagent-open-aside': '',
                onClick: () => {
                  props.openChildAside(resolved.address)
                  props.dismissOverlay()
                },
              },
              [h(IconChevronRightOutlineRegular, { size: 14 })],
            ),
        },
      )
    }
  },
})
