/** The side tab: retained child reference, embedded Chat content, live title, notices and row dialogs. */
import { defineComponent, Fragment, h, onBeforeUnmount, ref } from 'vue'
import type { PropType } from 'vue'
import {
  IconCheckOutlineRegular, IconQueueOutlineRegular, IconQuoteOutlineRegular, StateDot, Toast, Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { MessageId } from '@deepseek-ai/dsh-api-remotes/client'
import type { ChatNode, ChatSnapshot } from '@deepseek-ai/dsh-client-ui-chat-vue/client'
import type {} from '@deepseek-ai/dsh-client-ui-session-status/client'
import type { InjectFace, PropsLocale, PropsRenderFactories, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ConversationViewsProps, WorkspaceSelectedHandler } from '@deepseek-ai/dsh-client-ui-conversation-vue/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right-vue/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace-vue/client'
import type {} from '@deepseek-ai/dsh-message-quotes-vue/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SidechatArchiveConfirm, SidechatNotice, SidechatRenameTarget } from './control.ts'
import { SidechatArchiveModal, SidechatRenameModal } from './dialogs.tsx'
import { parseSidechatAddress } from './resource.ts'
import { sidechatDotState } from './section.tsx'
import type { NS } from './locales.ts'
import css from './views.module.css'

/** Fixed embedded Chat selection. */
function SidechatChatView({ renderSlot }: ConversationViewsProps) {
  return renderSlot('conversation.session', { view: 'chat' })
}
declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface SlotMap {
    /** Replace the embedded child Conversation; receives its Session scope and no owner data. Absence leaves the tab body empty. */
    'sidechat.conversation': { kind: 'single'; scope: 'session' }
  }
}

/** Root overlay inputs keep notices and row action dialogs alive when a conversation unmounts. */
export interface SidechatNoticeInjected {
  readonly hooks: {
    readonly notice: ObservableSnapshot<SidechatNotice | null>
    readonly renameTarget: ObservableSnapshot<SidechatRenameTarget | null>
    readonly archiveConfirm: ObservableSnapshot<SidechatArchiveConfirm | null>
  }
  readonly dismiss: () => void
  readonly undoArchive: (sessionId: SessionId, reopenIn?: readonly SessionId[]) => void
  readonly rename: (sessionId: SessionId, title: string) => Promise<void>
  readonly closeRename: () => void
  readonly stopAndArchive: (sessionId: SessionId) => Promise<void>
  readonly closeArchiveConfirm: () => void
}

type SidechatTabProps = PropsRuntime<'sidebar.right.pane.tab'> & PropsRenderSlots<'sidechat.conversation'> & PropsLocale<typeof NS>

/**
 * Bind a retained child reference around the shared Conversation, with loading and failure feedback.
 */
export const SidechatTab = defineComponent({
  name: 'SidechatTab',
  props: {
    useResource: { type: Function as PropType<SidechatTabProps['useResource']>, required: true },
    useTabInfo: { type: Function as PropType<SidechatTabProps['useTabInfo']>, required: true },
    SessionProvider: { type: Object as PropType<SidechatTabProps['SessionProvider']>, required: true },
    renderSlot: { type: Function as PropType<SidechatTabProps['renderSlot']>, required: true },
    t: { type: Function as PropType<SidechatTabProps['t']>, required: true },
  },
  setup(props) {
    const { tab } = props.useTabInfo()
    const resource = props.useResource<'sidechat'>(tab.contentId)
    return () =>
      h('div', { class: css.root, 'data-sidechat': '', 'data-sidebar-chat': '' }, [
        resource.value.value === undefined
          ? h(
            'p',
            { class: css.notice, role: resource.value.status === 'failed' ? 'alert' : 'status' },
            props.t(resource.value.status === 'failed' ? 'openFailed' : 'loading'),
          )
          : h(props.SessionProvider, { session: resource.value.value }, {
            default: () => props.renderSlot('sidechat.conversation', {}),
          }),
      ])
  },
})

/** A side conversation never shows the Hero, so its Workspace picker is never offered; a pick resolves without adoption. */
const ignoreWorkspacePick: WorkspaceSelectedHandler = () => Promise.resolve()

/** Main-conversation draft insertion verb injected into {@link SidechatInsertAction}. */
export interface SidechatInsertInjected {
  readonly insertIntoMain: (sideSessionId: SessionId, text: string) => boolean
}

/** Side-conversation fork-with-quote verb injected into {@link SidechatSelectionAction}. */
export interface SidechatSelectionInjected {
  readonly forkWithQuote: (sessionId: SessionId, quoteText: string) => boolean
}

function finalizedReplyText(snapshot: ChatSnapshot, messageId: MessageId): string {
  let dividerSeq = -1
  let closing: ChatNode<'turn-tail'>['data']['closing'] = null
  for (const node of snapshot.nodes.values()) {
    if (node.kind === 'inherited-history') {
      dividerSeq = node.anchorSeq
      continue
    }
    if (node.kind !== 'turn-tail') continue
    const candidate = (node as ChatNode<'turn-tail'>).data.closing
    if (candidate?.finalNode.messageId === messageId) closing = candidate
  }
  if (closing === null || closing.finalNode.seq <= dividerSeq) return ''
  return closing.blocks.flatMap(block => block.kind === 'text' ? [block.text] : []).join('').trim()
}

type SidechatConversationProps = PropsRuntime<'sidechat.conversation'> & PropsRenderFactories

/**
 * Render the shared Conversation content, Chat view and composer, with the child's Session scope.
 */
export function SidechatConversation({ renderFactorySlot }: SidechatConversationProps) {
  return renderFactorySlot('conversation.content', { variant: 'embedded', phase: 'active', hero: false, onWorkspaceSelected: ignoreWorkspacePick }, {
    slots: { views: SidechatChatView },
  })
}

type SidechatInsertActionProps = PropsRuntime<'conversation.chat.assistant-actions'> & InjectFace<SidechatInsertInjected> & PropsLocale<typeof NS>

/**
 * Assistant-message action offered only inside a side conversation whose source main conversation remains unarchived.
 */
export const SidechatInsertAction = defineComponent({
  name: 'SidechatInsertAction',
  props: {
    sessionId: { type: String as PropType<SidechatInsertActionProps['sessionId']>, required: true },
    messageId: { type: String as PropType<SidechatInsertActionProps['messageId']>, required: true },
    useSessions: { type: Function as PropType<SidechatInsertActionProps['useSessions']>, required: true },
    useWorkspaces: { type: Function as PropType<SidechatInsertActionProps['useWorkspaces']>, required: true },
    useChat: { type: Function as PropType<SidechatInsertActionProps['useChat']>, required: true },
    insertIntoMain: { type: Function as PropType<SidechatInsertActionProps['insertIntoMain']>, required: true },
    t: { type: Function as PropType<SidechatInsertActionProps['t']>, required: true },
  },
  setup(props) {
    const parentId = props.useSessions((list) => {
      const side = list.byId[props.sessionId]
      const id = side?.origin === 'side' ? side.parentId : undefined
      return id !== undefined && list.byId[id] !== undefined ? id : undefined
    })
    const eligible = props.useWorkspaces(workspaces => parentId.value !== undefined && !workspaces.archivedSessionIds.includes(parentId.value))
    const text = props.useChat(snapshot => eligible.value ? finalizedReplyText(snapshot, props.messageId) : '')
    const inserted = ref(false)
    let timer: ReturnType<typeof setTimeout> | undefined

    onBeforeUnmount(() => {
      clearTimeout(timer)
    })

    const onInsert = (): void => {
      if (!props.insertIntoMain(props.sessionId, text.value)) return
      inserted.value = true
      clearTimeout(timer)
      timer = setTimeout(() => {
        timer = undefined
        inserted.value = false
      }, 1500)
    }

    return () => {
      if (!eligible.value || text.value === '') return null
      const label = props.t(inserted.value ? 'action.insertedToMain' : 'action.insertToMain')
      return h(
        Tooltip,
        { label, side: 'bottom' },
        {
          default: () =>
            h(
              'button',
              { type: 'button', class: css.assistantAction, 'aria-label': label, onClick: onInsert },
              [inserted.value ? h(IconCheckOutlineRegular) : h(IconQuoteOutlineRegular)],
            ),
        },
      )
    }
  },
})

type SidechatSelectionActionProps = PropsRuntime<'conversation.chat.selection-actions'> & InjectFace<SidechatSelectionInjected> & PropsLocale<typeof NS>

/**
 * Floating selection-pill action offered only in a main conversation.
 */
export const SidechatSelectionAction = defineComponent({
  name: 'SidechatSelectionAction',
  props: {
    sessionId: { type: String as PropType<SidechatSelectionActionProps['sessionId']>, required: true },
    readText: { type: Function as PropType<SidechatSelectionActionProps['readText']>, required: true },
    clearSelection: { type: Function as PropType<SidechatSelectionActionProps['clearSelection']>, required: true },
    dismiss: { type: Function as PropType<SidechatSelectionActionProps['dismiss']>, required: true },
    useSessions: { type: Function as PropType<SidechatSelectionActionProps['useSessions']>, required: true },
    forkWithQuote: { type: Function as PropType<SidechatSelectionActionProps['forkWithQuote']>, required: true },
    t: { type: Function as PropType<SidechatSelectionActionProps['t']>, required: true },
  },
  setup(props) {
    const eligible = props.useSessions((list) => {
      const origin = list.byId[props.sessionId]?.origin
      return origin !== 'side' && origin !== 'subagent'
    })
    return () => {
      if (!eligible.value) return null
      const label = props.t('title')
      return h(
        'button',
        {
          type: 'button',
          class: css.selectionAction,
          'aria-label': label,
          onPointerdown: (event: PointerEvent) => { event.preventDefault() },
          onClick: () => {
            const text = props.readText()
            if (text === null) {
              props.dismiss()
              return
            }
            if (!props.forkWithQuote(props.sessionId, text)) return
            props.clearSelection()
            props.dismiss()
          },
        },
        label,
      )
    }
  },
})

type SidechatTitleProps = PropsRuntime<'sidebar.right.pane.tab.title'> & PropsLocale<typeof NS>

/**
 * Live child title in docked and floating headers.
 */
export const SidechatTitle = defineComponent({
  name: 'SidechatTitle',
  props: {
    useTabInfo: { type: Function as PropType<SidechatTitleProps['useTabInfo']>, required: true },
    useSessions: { type: Function as PropType<SidechatTitleProps['useSessions']>, required: true },
    useSessionStatus: { type: Function as PropType<SidechatTitleProps['useSessionStatus']>, required: true },
    t: { type: Function as PropType<SidechatTitleProps['t']>, required: true },
  },
  setup(props) {
    const { tab } = props.useTabInfo()
    const id = parseSidechatAddress(tab.contentId)
    const title = props.useSessions(value => (id === undefined ? undefined : value.byId[id]?.displayTitle))
    const running = props.useSessions(value => id !== undefined && value.byId[id]?.running === true)
    const state = props.useSessionStatus(statuses => (id === undefined ? 'idle' : sidechatDotState(statuses.get(id), running.value)))
    return () =>
      h(Fragment, null, [
        h('span', { class: css.titleIcon, 'aria-hidden': 'true' }, [
          state.value === 'idle' ? h(IconQueueOutlineRegular, { size: 16 }) : h(StateDot, { state: state.value }),
        ]),
        title.value ?? props.t('title'),
      ])
  },
})

type SidechatToastProps = PropsRuntime<'shell.overlay'> & InjectFace<SidechatNoticeInjected> & PropsLocale<typeof NS>

/**
 * Render the active outcome Toast and any pending rename or stop-and-archive dialog in `shell.overlay`.
 */
export const SidechatToast = defineComponent({
  name: 'SidechatToast',
  props: {
    useNotice: { type: Function as PropType<SidechatToastProps['useNotice']>, required: true },
    useRenameTarget: { type: Function as PropType<SidechatToastProps['useRenameTarget']>, required: true },
    useArchiveConfirm: { type: Function as PropType<SidechatToastProps['useArchiveConfirm']>, required: true },
    dismiss: { type: Function as PropType<SidechatToastProps['dismiss']>, required: true },
    undoArchive: { type: Function as PropType<SidechatToastProps['undoArchive']>, required: true },
    rename: { type: Function as PropType<SidechatToastProps['rename']>, required: true },
    closeRename: { type: Function as PropType<SidechatToastProps['closeRename']>, required: true },
    stopAndArchive: { type: Function as PropType<SidechatToastProps['stopAndArchive']>, required: true },
    closeArchiveConfirm: { type: Function as PropType<SidechatToastProps['closeArchiveConfirm']>, required: true },
    t: { type: Function as PropType<SidechatToastProps['t']>, required: true },
  },
  setup(props) {
    const notice = props.useNotice(value => value)
    const renameTarget = props.useRenameTarget(value => value)
    const archiveConfirm = props.useArchiveConfirm(value => value)
    return () => {
      const currentNotice = notice.value
      const currentRename = renameTarget.value
      const currentArchive = archiveConfirm.value
      if (currentNotice === null && currentRename === null && currentArchive === null) return null
      const undoId = currentNotice?.undoSessionId
      const reopenIn = currentNotice?.reopenIn
      const actions = undoId === undefined
        ? undefined
        : [{ label: props.t('archive.undo'), onClick: () => { props.dismiss(); props.undoArchive(undoId, reopenIn) } }]
      return h(Fragment, null, [
        currentNotice !== null
          ? h(Toast, {
            key: currentNotice.serial,
            text: props.t(currentNotice.key),
            ...(currentNotice.tone === undefined ? {} : { tone: currentNotice.tone }),
            ...(currentNotice.holdMs === undefined ? {} : { holdMs: currentNotice.holdMs }),
            ...(actions === undefined ? {} : { actions }),
            onDone: props.dismiss,
          })
          : null,
        currentRename !== null
          ? h(SidechatRenameModal, {
            key: currentRename.sessionId,
            target: currentRename,
            onRename: props.rename,
            onClose: props.closeRename,
            t: props.t,
          })
          : null,
        currentArchive !== null
          ? h(SidechatArchiveModal, {
            key: currentArchive.sessionId,
            target: currentArchive,
            onConfirm: props.stopAndArchive,
            onClose: props.closeArchiveConfirm,
            t: props.t,
          })
          : null,
      ])
    }
  },
})
