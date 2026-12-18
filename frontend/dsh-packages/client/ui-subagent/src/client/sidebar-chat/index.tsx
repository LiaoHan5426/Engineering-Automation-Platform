/** Right-Sidebar presentation of an existing subagent or dragged root Session Conversation. */
import { computed, defineComponent, Fragment, h } from 'vue'
import type { Context } from '@deepseek-ai/cordis'
import type { ISessions, SessionReference, SessionTarget } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ResourceProvider } from '@deepseek-ai/dsh-client-resources/client'
import type { ConversationViewsProps, WorkspaceSelectedHandler } from '@deepseek-ai/dsh-client-ui-conversation-vue/client'
import type { PaneId, SidebarRightTabDefinition } from '@deepseek-ai/dsh-client-ui-sidebar-right-vue/client'
import type { HostObservable, PropsRenderFactories, PropsRenderSlots, PropsRuntime, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SubagentAddress } from '@deepseek-ai/dsh-subagent/client'
import { NS } from '../locales.ts'
import css from './SidebarChat.module.css'
import {
  SESSION_DRAG_TYPE, SessionDropZone, type SessionDrag, type SessionDropTarget, type SessionDropZoneInjected,
} from './SessionDropZone.tsx'

/** Stable implementation identity for the Sidebar tab body. */
export const SUBAGENT_CHAT_ID = '@deepseek-ai/dsh-client-ui-subagent-vue'
/** Resource-address prefix for an embedded Session chat. */
export const SUBAGENT_CHAT_ADDRESS = 'dsh-resource://subagentchat/session/'
/** Value retained by one live chat resource occurrence. */
export interface SubagentChatResource {
  readonly address: SessionTarget
  readonly reference: SessionReference
}

declare module '@deepseek-ai/dsh-api-session-controller/client' {
  interface SessionReferenceSourceMap {
    sidebarChat: unknown
  }
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface ResourceProtocolMap {
    subagentchat: SubagentChatResource
  }
  interface SlotMap {
    /** Session-scoped Conversation occurrence hosted by one Sidebar chat tab. */
    'sidebar.chat.conversation': {
      kind: 'single'
      scope: 'session'
      inject: SidebarChatInjected
    }
  }
}

/** Address one subagent Session together with the routing facts needed to restore it. */
export function subagentChatAddress(address: SubagentAddress): string {
  const query = new URLSearchParams({
    parent: address.parentSessionId,
    mode: address.mode,
  })
  return `${SUBAGENT_CHAT_ADDRESS}${encodeURIComponent(address.childSessionId)}?${query}`
}

/** Address one root Session, which carries no routing query. */
export function sessionChatAddress(sessionId: SessionId): string {
  return `${SUBAGENT_CHAT_ADDRESS}${encodeURIComponent(sessionId)}`
}

/** Parse one canonical Sidebar chat resource address. */
export function parseSubagentChatAddress(value: string): SessionTarget | undefined {
  let url: URL
  try {
    url = new URL(value)
  } catch (_invalidUrl) {
    return undefined
  }
  if (url.protocol !== 'dsh-resource:' || url.hostname.toLowerCase() !== 'subagentchat') return undefined
  const parts = url.pathname.split('/').filter(Boolean)
  if (parts.length !== 2 || parts[0] !== 'session') return undefined
  let sessionId: SessionId
  try {
    sessionId = decodeURIComponent(parts[1] as string) as SessionId
  } catch (_invalidEncoding) {
    return undefined
  }
  if (url.search === '') return sessionId
  const parentSessionId = url.searchParams.get('parent')
  const mode = url.searchParams.get('mode')
  if (parentSessionId === null || parentSessionId === '' || (mode !== 'one-shot' && mode !== 'continuable' && mode !== 'unknown')) {
    return undefined
  }
  return { parentSessionId: parentSessionId as SessionId, childSessionId: sessionId, mode }
}

function waitForAbort(signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    signal.addEventListener('abort', () => { resolve() }, { once: true })
  })
}

function isAbortRequested(signal: AbortSignal): boolean {
  return signal.aborted
}

function subagentChatResourceProvider(sessions: ISessions): ResourceProvider<'subagentchat'> {
  return {
    protocol: 'subagentchat',
    async *open(resourceAddress, { signal }) {
      const address = parseSubagentChatAddress(resourceAddress)
      if (address === undefined) throw new Error(`ui-subagent: invalid chat resource address "${resourceAddress}"`)
      if (isAbortRequested(signal)) return
      const reference = sessions.retain(address, { source: 'sidebarChat', signal, facets: { conversation: true } })
      try {
        yield { ok: true, value: { address, reference } }
        await waitForAbort(signal)
      } finally {
        reference.release()
      }
    },
  }
}

function frameColumnOf(node: Element): Element | undefined {
  for (let element = node, parent = node.parentElement; parent !== null; element = parent, parent = parent.parentElement) {
    if (parent.querySelector(':scope > [data-shell-overlay]') !== null) return element
  }
  return undefined
}

function dropTargets(doc: Document, onScreen: SessionId, column: Element | undefined): SessionDropTarget[] {
  const inset = Math.round(column?.getBoundingClientRect().right ?? 0)
  const panel = [...doc.querySelectorAll('[data-sidebar-right-panel]')]
    .find(element => element.getAttribute('data-sidebar-right-session') === onScreen)
  if (panel?.hasAttribute('data-sidebar-right-open') === true) {
    const panes = [...panel.querySelectorAll('[data-dockkit-pane]')].flatMap((pane) => {
      const rect = pane.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0 ? [{ paneId: pane.getAttribute('data-dockkit-pane') as PaneId, rect }] : []
    })
    if (panes.length > 0) {
      return panes.map(({ paneId, rect }) => ({
        paneId, left: Math.round(rect.left), top: Math.round(rect.top), width: Math.round(rect.width), height: Math.round(rect.height),
      }))
    }
  }
  const viewport = doc.documentElement.clientWidth
  const width = Math.round(panel?.getBoundingClientRect().width ?? 0)
  const left = Math.max(inset, width > 0 ? viewport - width : inset)
  const top = Math.round(column?.getBoundingClientRect().top ?? 0)
  return [{ left, top, width: Math.max(0, viewport - left), height: Math.max(0, doc.documentElement.clientHeight - top) }]
}

/** Track Session rows dragged from the Session list while another Session is on screen. */
export function trackSessionDrags(doc: Document, mounted: () => SessionId | undefined): {
  readonly source: HostObservable<SessionDrag | undefined>
  readonly dispose: () => void
} {
  let current: SessionDrag | undefined
  const listeners = new Set<() => void>()
  const publish = (next: SessionDrag | undefined): void => {
    if (next === current) return
    current = next
    for (const listener of listeners) listener()
  }
  const start = (event: DragEvent): void => {
    const id = event.dataTransfer?.getData(SESSION_DRAG_TYPE) as SessionId | undefined
    const onScreen = mounted()
    if (id === undefined || id === '' || onScreen === undefined || onScreen === id) {
      publish(undefined)
      return
    }
    publish({ sessionId: id, targets: dropTargets(doc, onScreen, frameColumnOf(event.target as Element)) })
  }
  const end = (): void => { publish(undefined) }
  const move = (event: MouseEvent): void => { if (event.buttons === 0) end() }
  doc.addEventListener('dragstart', start)
  doc.addEventListener('dragend', end)
  doc.addEventListener('drop', end)
  doc.addEventListener('mousemove', move)
  return {
    source: {
      getSnapshot: () => current,
      subscribe: (listener) => {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    },
    dispose: () => {
      doc.removeEventListener('dragstart', start)
      doc.removeEventListener('dragend', end)
      doc.removeEventListener('drop', end)
      doc.removeEventListener('mousemove', move)
    },
  }
}

/** Navigation injected into the child-Session Conversation host. */
export interface SidebarChatInjected {
  /** Open the Workspace's blank Session as the main Session. */
  readonly openWorkspace: WorkspaceSelectedHandler
}

/** Fixed Chat selection used by an embedded Conversation occurrence. */
export const FixedChatConversationView = defineComponent((props: ConversationViewsProps) => {
  return () => h(Fragment, null, [props.renderSlot('conversation.session', { view: 'chat' })])
}, { name: 'FixedChatConversationView', inheritAttrs: false, props: ['renderSlot'] })

/** Props supplied to the child-Session Conversation host. */
export type ConversationSlotPanelProps = PropsRuntime<'sidebar.chat.conversation'> & PropsRenderFactories

/** Render the shared Conversation content for one explicitly provided child Session. */
export const ConversationSlotPanel = defineComponent((props: ConversationSlotPanelProps) => {
  const session = props.useSession(value => value)
  const conversation = props.useConversation(value => value)
  const summaryBlank = props.useSessions(state => state.byId[props.sessionId]?.blank)
  return () => {
    const current = session.value
    const active = conversation.value.activeTargets.size > 0 || (!current.blank && !current.awaitingFirstTurn) || current.running
    const shellPhase = active ? 'active' : current.promptAttempted ? 'engaging' : 'blank'
    const settling = shellPhase === 'blank' && current.openState === 'loading' && summaryBlank.value !== true
    const hero = shellPhase === 'blank' && (current.openState === 'open' || summaryBlank.value === true)
    return props.renderFactorySlot(
      'conversation.content',
      { variant: 'embedded', phase: settling ? 'settling' : hero ? 'hero' : 'active', hero, onWorkspaceSelected: props.openWorkspace },
      { slots: { views: FixedChatConversationView } },
    )
  }
}, { props: ['sessionId', 'useSession', 'useConversation', 'useSessions', 'renderFactorySlot', 'openWorkspace'], inheritAttrs: false })

/** Props supplied to the parent-Session Sidebar tab body. */
export type SidebarChatTabProps = PropsRuntime<'sidebar.right.pane.tab'> & PropsRenderSlots<'sidebar.chat.conversation'>

/** Bind a chat resource's child reference around its Conversation slot. */
export const SidebarChatTab = defineComponent((props: SidebarChatTabProps) => {
  const tabInfo = props.useTabInfo()
  const resource = (props.useResource as unknown as (address: unknown) => { value?: { value?: { reference: import('@deepseek-ai/dsh-api-session-controller/client').SessionReference } } })(computed(() => tabInfo.value.tab.contentId))
  return () => {
    const current = resource.value?.value
    return h('div', { class: css.root, 'data-sidebar-chat': '' }, current === undefined ? [] : [
      h(props.SessionProvider, { session: current.reference, children: null }, {
        default: () => props.renderSlot('sidebar.chat.conversation', {}),
      }),
    ])
  }
}, { props: ['useResource', 'useTabInfo', 'SessionProvider', 'renderSlot'], inheritAttrs: false })

/** Register the chat resource owner and its right-Sidebar presentation. */
export function registerSidebarChat(ctx: Context, t: TranslateNS<typeof NS>): void {
  ctx.effect(() => ctx.resources.register(subagentChatResourceProvider(ctx.sessions)), 'ui-subagent: Sidebar chat resources')
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: SUBAGENT_CHAT_ID,
    kind: 'subagentchat',
    patterns: [`${SUBAGENT_CHAT_ADDRESS}**`],
    priority: 'builtin',
    canOpen: address => parseSubagentChatAddress(address) !== undefined,
    title: (address) => {
      const target = parseSubagentChatAddress(address)
      if (target === undefined) return t('sidebar.chat')
      const id = typeof target === 'string' ? target : target.childSessionId
      const summary = ctx.sessions.list.getSnapshot().byId[id]
      return summary?.projectionValues?.subagent?.label ?? summary?.displayTitle ?? id
    },
  } satisfies SidebarRightTabDefinition), 'ui-subagent: Sidebar chat type')
  const chatInjected: SidebarChatInjected = {
    openWorkspace: (workspaceId, adopt) => ctx.uiWorkspace.openWorkspace(workspaceId, adopt),
  }
  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: SUBAGENT_CHAT_ID,
    children: { 'sidebar.chat.conversation': { kind: 'single', scope: 'session', inject: chatInjected } },
  }, SidebarChatTab)), 'ui-subagent: Sidebar chat body')
  ctx.effect(() => ctx.slots.inject('sidebar.chat.conversation', () => ctx.slots.register({
    name: 'sidebar.chat.conversation',
  }, ConversationSlotPanel)), 'ui-subagent: Sidebar Conversation')
  if (typeof document === 'undefined') return
  ctx.effect(() => {
    const drags = trackSessionDrags(document, () => ctx.sidebarRight.mounted.getSnapshot())
    const injected: SessionDropZoneInjected = {
      hooks: { sessionDrag: drags.source },
      openAside: (sessionId, paneId) => {
        if (ctx.sidebarRight.mounted.getSnapshot() === undefined) return
        ctx.sidebarRight.openResource(
          sessionChatAddress(sessionId),
          paneId === undefined ? { kind: 'subagentchat', destination: 'sidebar' } : { kind: 'subagentchat', paneId },
        )
      },
    }
    const disposeZone = ctx.slots.inject('shell.overlay', () => ctx.slots.register({
      name: 'shell.overlay',
      id: 'subagent.session-drop',
      locale: NS,
      inject: () => injected,
    }, SessionDropZone))
    return () => {
      disposeZone()
      drags.dispose()
    }
  }, 'ui-subagent: Session drop target')
}
