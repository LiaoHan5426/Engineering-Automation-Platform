/**
 * The review page's chat tab: a conversation about one change request in a blank Session of a Workspace.
 */
import { computed, defineComponent, h, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import type { ComputedRef, PropType } from 'vue'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ConversationViewsProps, WorkspaceSelectedHandler, WorkspaceSessionAdopter } from '@deepseek-ai/dsh-client-ui-conversation-vue/client'
import type { PropsLocale, PropsRenderFactories, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ForgeReviewChangeRequest } from '../../types.ts'
import type { ForgePanelKey, NS } from '../locales.ts'
import type {} from '../slots.ts'
import css from './ReviewPage.module.css'

type Translate = PropsLocale<typeof NS>['t']

export type ReviewDraft =
  | { readonly kind: 'reference'; readonly frame: ForgeReviewChangeRequest }
  | { readonly kind: 'prompt'; readonly frame: ForgeReviewChangeRequest; readonly text: string }

export interface ReviewChatFace {
  readonly connect: (frame: ForgeReviewChangeRequest) => Promise<SessionId | undefined>
  readonly connectWorkspace: (workspaceId: Parameters<WorkspaceSelectedHandler>[0]) => Promise<SessionId>
  readonly workspaceFailed: (error: unknown) => void
  readonly retain: (sessionId: SessionId) => SessionReference
  readonly stage: (sessionId: SessionId, url: string | null) => void
  readonly fill: (reference: SessionReference, draft: ReviewDraft) => Promise<void>
  readonly openInMain: (sessionId: SessionId) => void
  readonly requestWorktree: (sessionId: SessionId) => void
}

const PROMPTS: readonly { readonly key: ForgePanelKey; readonly worktree: boolean }[] = [
  { key: 'reviewPage.chat.prompt.review', worktree: false },
  { key: 'reviewPage.chat.prompt.test', worktree: true },
  { key: 'reviewPage.chat.prompt.checks', worktree: false },
]

/** The Chat view only, which the embedded conversation shows. */
export function ReviewChatView(props: ConversationViewsProps) {
  return props.renderSlot('conversation.session', { view: 'chat' })
}

export type ReviewConversationProps = PropsRuntime<'forge.review.conversation'> & PropsRenderFactories

/**
 * Render the shared conversation content for the Session the chat tab shows.
 */
export const ReviewConversation = defineComponent({
  name: 'ReviewConversation',
  props: {
    sessionId: { type: String as unknown as PropType<ReviewConversationProps['sessionId']>, required: true },
    useSession: { type: Function as PropType<ReviewConversationProps['useSession']>, required: true },
    useConversation: { type: Function as PropType<ReviewConversationProps['useConversation']>, required: true },
    useSessions: { type: Function as PropType<ReviewConversationProps['useSessions']>, required: true },
    renderFactorySlot: { type: Function as PropType<ReviewConversationProps['renderFactorySlot']>, required: true },
    headline: { type: String, required: true },
    onWorkspaceSelected: { type: Function as PropType<ReviewConversationProps['onWorkspaceSelected']>, required: true },
  },
  setup(props) {
    const session = props.useSession(value => value)
    const conversation = props.useConversation(value => value)
    const blankSummary = props.useSessions(state => state.byId[props.sessionId]?.blank)

    return () => {
      const s = session.value
      const conv = conversation.value
      const blank = blankSummary.value
      const active = conv.activeTargets.size > 0 || (!s.blank && !s.awaitingFirstTurn) || s.running
      const settling = !active && !s.promptAttempted && s.openState === 'loading' && blank !== true
      const hero = !active && !s.promptAttempted && (s.openState === 'open' || blank === true)
      const phase = settling ? 'settling' : hero ? 'hero' : 'active'
      return h('div', { class: css.conversation, 'data-forge-review-conversation': props.sessionId }, [
        props.renderFactorySlot(
          'conversation.content',
          { variant: 'embedded', phase, hero, headline: props.headline, onWorkspaceSelected: props.onWorkspaceSelected },
          { slots: { views: ReviewChatView } },
        ),
      ])
    }
  },
})

export interface ReviewConversation {
  readonly failed: ComputedRef<boolean>
  readonly reference: ComputedRef<SessionReference | null>
  readonly moveTo: (sessionId: SessionId, adopt: WorkspaceSessionAdopter) => void
  readonly markFilled: (sessionId: SessionId) => void
  readonly start: () => Promise<SessionReference | undefined>
}

interface Held {
  readonly sessionId: SessionId
  readonly reference: SessionReference
}

/**
 * Keep the conversation of the shown change request.
 */
export function useReviewConversation(
  frame: () => ForgeReviewChangeRequest | undefined,
  sessionId: () => SessionId | undefined,
  onConversation: (sessionId: SessionId | null) => void,
  chat: ReviewChatFace,
): ReviewConversation {
  const failed = ref(false)
  const reference = shallowRef<{ readonly sessionId: SessionId; readonly reference: SessionReference } | null>(null)
  let held: Held | null = null
  const filled = new Map<SessionId, Promise<void>>()
  let connecting: Promise<SessionId | undefined> | null = null
  let alive = true

  const hold = (id: SessionId): void => {
    if (held?.sessionId === id) return
    held?.reference.release()
    const retained = chat.retain(id)
    held = { sessionId: id, reference: retained }
    reference.value = { sessionId: id, reference: retained }
  }

  const moveTo = (id: SessionId, adopt: WorkspaceSessionAdopter): void => {
    const previous = held
    const retained = chat.retain(id)
    try {
      adopt(id)
    } catch (error: unknown) {
      retained.release()
      throw error
    }
    held = { sessionId: id, reference: retained }
    reference.value = { sessionId: id, reference: retained }
    previous?.reference.release()
  }

  onBeforeUnmount(() => {
    alive = false
    held?.reference.release()
    held = null
  })

  const fillOnce = async (retained: SessionReference, shown: ForgeReviewChangeRequest): Promise<void> => {
    let filling = filled.get(retained.sessionId)
    if (filling === undefined) {
      filling = chat.fill(retained, { kind: 'reference', frame: shown })
      filled.set(retained.sessionId, filling)
    }
    await filling
  }

  const markFilled = (id: SessionId) => { filled.set(id, Promise.resolve()) }

  watch(
    () => [sessionId(), frame()?.url] as const,
    ([id, url]) => {
      if (id === undefined || url === undefined) return
      hold(id)
      chat.stage(id, url)
    },
    { immediate: true },
  )

  watch(
    () => [frame(), reference.value, sessionId()] as const,
    ([shown, refVal, id]) => {
      if (shown === undefined || refVal === null || refVal.sessionId !== id) return
      void fillOnce(refVal.reference, shown)
    },
    { immediate: true },
  )

  const start = async (): Promise<SessionReference | undefined> => {
    const shown = frame()
    if (shown === undefined) return undefined
    let id = sessionId()
    if (id === undefined) {
      connecting ??= chat.connect(shown).catch(() => undefined).then((connected) => {
        connecting = null
        if (connected === undefined) {
          if (alive) failed.value = true
          return undefined
        }
        chat.stage(connected, shown.url)
        onConversation(connected)
        if (alive) hold(connected)
        return connected
      })
      id = await connecting
      if (id === undefined || !alive) return undefined
    }
    hold(id)
    const retained = held?.reference
    if (retained === undefined) return undefined
    await fillOnce(retained, shown)
    return retained
  }

  return {
    failed: computed(() => failed.value),
    reference: computed(() => (reference.value !== null && reference.value.sessionId === sessionId() ? reference.value.reference : null)),
    moveTo,
    markFilled,
    start,
  }
}

export interface ReviewChatProps extends Pick<PropsRenderSlots<'forge.review.conversation'>, 'renderSlot' | 'SessionProvider'> {
  readonly frame: ForgeReviewChangeRequest
  readonly sessionId: SessionId | undefined
  readonly conversation: ReviewConversation
  readonly onConversation: (sessionId: SessionId | null) => void
  readonly chat: ReviewChatFace
  readonly t: Translate
}

function renderChatBar({ frame, sessionId, reference, chat, onConversation, t }: {
  readonly frame: ForgeReviewChangeRequest
  readonly sessionId: SessionId
  readonly reference: SessionReference
  readonly chat: ReviewChatFace
  readonly onConversation: (sessionId: SessionId | null) => void
  readonly t: Translate
}) {
  const startNew = (): void => {
    chat.stage(sessionId, null)
    onConversation(null)
  }
  const openMain = (): void => { chat.openInMain(sessionId) }
  return h('div', { class: css.chatBar }, [
    h(
      'span',
      { class: css.chatPrompts },
      PROMPTS.map(prompt =>
        h(
          Button,
          {
            key: prompt.key,
            size: 'sm',
            variant: 'outline',
            onClick: () => {
              if (prompt.worktree) chat.requestWorktree(sessionId)
              void chat.fill(reference, { kind: 'prompt', frame, text: t(prompt.key) })
            },
          },
          { default: () => t(prompt.key) },
        ),
      ),
    ),
    h('span', { class: css.chatActions }, [
      h(Button, { size: 'sm', variant: 'ghost', onClick: startNew }, { default: () => t('reviewPage.chat.new') }),
      h(Button, { size: 'sm', variant: 'ghost', onClick: openMain }, { default: () => t('reviewPage.chat.openMain') }),
    ]),
  ])
}

/**
 * Render the chat tab.
 */
export const ReviewChat = defineComponent({
  name: 'ReviewChat',
  props: {
    frame: { type: Object as PropType<ForgeReviewChangeRequest>, required: true },
    sessionId: { type: String as unknown as PropType<SessionId | undefined>, default: undefined },
    conversation: { type: Object as PropType<ReviewConversation>, required: true },
    onConversation: { type: Function as PropType<(sessionId: SessionId | null) => void>, required: true },
    chat: { type: Object as PropType<ReviewChatFace>, required: true },
    renderSlot: { type: Function as PropType<ReviewChatProps['renderSlot']>, required: true },
    SessionProvider: { type: Object as PropType<ReviewChatProps['SessionProvider']>, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    let picks = 0
    let shown: SessionId | undefined = props.sessionId
    watch(() => props.sessionId, (id) => { shown = id })
    onBeforeUnmount(() => { shown = undefined })

    watch(
      () => [props.sessionId, props.conversation.failed.value] as const,
      ([id, isFailed]) => {
        if (id === undefined && !isFailed) void props.conversation.start()
      },
      { immediate: true },
    )

    const selectWorkspace: WorkspaceSelectedHandler = async (workspaceId, adopt) => {
      const started = shown
      if (started === undefined) return
      picks += 1
      const pick = picks
      const wanted = (): boolean => shown === started && picks === pick
      let next: SessionId
      try {
        next = await props.chat.connectWorkspace(workspaceId)
      } catch (error: unknown) {
        if (wanted()) props.chat.workspaceFailed(error)
        throw error
      }
      if (!wanted() || next === started) return
      props.conversation.moveTo(next, adopt)
      props.conversation.markFilled(next)
      props.chat.stage(started, null)
      props.onConversation(next)
    }

    return () => {
      if (props.conversation.failed.value) {
        return h('div', { class: css.centered, role: 'status' }, [
          h('p', { class: css.emptyTitle }, props.t('reviewPage.chat.unavailable')),
        ])
      }
      const refVal = props.conversation.reference.value
      if (props.sessionId === undefined || refVal === null) return h('div', { class: css.centered })
      const name = props.t('change.number', { number: props.frame.ref.number })
      const repository = props.frame.ref.repository
      return h('div', { class: css.chat }, [
        renderChatBar({
          frame: props.frame,
          sessionId: props.sessionId,
          reference: refVal,
          chat: props.chat,
          onConversation: props.onConversation,
          t: props.t,
        }),
        h(props.SessionProvider, { session: refVal }, {
          default: () =>
            props.renderSlot('forge.review.conversation', {
              headline: props.t('reviewPage.chat.headline', { name: `${repository.name} ${name}` }),
              onWorkspaceSelected: selectWorkspace,
            }),
        }),
      ])
    }
  },
})
