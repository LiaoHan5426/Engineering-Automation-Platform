/**
 * The review page's change request detail: its conversation, its summary, changes, and chat tabs, and the changes view.
 */
import { computed, defineComponent, h, isRef, ref, watch, type MaybeRef } from 'vue'
import type { PropType } from 'vue'
import type { FactoryComponentPropsOf, HostObservable, SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-responsive/client'
import type { ForgeReviewThread } from '@deepseek-ai/dsh-experimental-forge/types'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ForgeExtensionState, ForgeReviewChangeRequest } from '../../types.ts'
import type { ChangeRequestActions } from '../ChangeRequestCard.tsx'
import type { ForgeLensDescription } from '../changes-service.ts'
import { ChangesView, type ChangesTabInjected, type ChangesViewTab } from '../ChangesTab.tsx'
import { useMinuteClock } from '../minute-clock.ts'
import { useHostStream, type StreamRead } from './host-stream.ts'
import { ReviewChat, useReviewConversation, type ReviewChatFace } from './ReviewChat.tsx'
import { ReviewDetail, type ReviewSummaryFace } from './ReviewDetail.tsx'
import type { QuoteCopy, ReviewSelection } from '../review.ts'
import type { HostStream, StreamSnapshot } from '../source.ts'
import type { ChangesPanelState } from '../status.ts'
import { changesTabOf, type ReviewTab } from './review-store.ts'
import type { ReviewChangesFace, ReviewPageProps } from './ReviewPage.tsx'

const CHAT_QUOTE_COPY: QuoteCopy = { add: 'reviewPage.addToChat', added: 'reviewPage.addedToChat', failed: 'reviewPage.addToChatFailed' }

function fixedHook<T>(value: T): SnapshotSelectorHook<T> {
  return ((selector: (snapshot: T) => unknown) => ref(selector(value))) as unknown as SnapshotSelectorHook<T>
}

const NO_LENSES = fixedHook<readonly ForgeLensDescription[]>([])
const NO_EXTENSIONS = fixedHook<StreamSnapshot<ForgeExtensionState | null>>({ state: null, disconnected: false })
const NO_RECONNECT = (): void => {}
const NO_SLOT = (): null => null

const ReviewChanges = defineComponent({
  name: 'ReviewChanges',
  props: {
    frame: { type: Object as PropType<ForgeReviewChangeRequest>, required: true },
    visible: { type: Boolean, required: true },
    bindCommands: { type: Function as PropType<ChangesViewTab['actions']['bindCommands']>, required: true },
    changes: { type: Object as PropType<Omit<ChangesTabInjected, 'keyedHooks' | 'hooks' | 'reconnect' | 'changeActions'>>, required: true },
    queueId: { type: String, default: undefined },
    useStore: { type: Function as PropType<ReviewPageProps['useStore']>, required: true },
    actions: { type: Object as PropType<ReviewPageProps['actions']>, required: true },
    t: { type: Function as PropType<ReviewPageProps['t']>, required: true },
  },
  setup(props) {
    const lifetime = ref<AbortController | null>(null)
    watch(
      () => props.frame.url,
      (_url, _prev, onCleanup) => {
        const controller = new AbortController()
        lifetime.value = controller
        onCleanup(() => { controller.abort() })
      },
      { immediate: true },
    )

    return () => {
      if (lifetime.value === null) return null
      const url = props.frame.url
      const tab: ChangesViewTab = {
        id: changesTabOf(url),
        visible: props.visible,
        navigation: { address: url, params: undefined, revision: 1 },
        signal: lifetime.value.signal,
        actions: { bindCommands: props.bindCommands },
      }
      const source = { kind: 'change' as const, url }
      const snapshot: { readonly state: ChangesPanelState; readonly disconnected: boolean } = {
        state: { checkout: { state: 'none' }, repository: props.frame.ref.repository, local: null, changeRequests: [props.frame] },
        disconnected: false,
      }
      const reviewQueueId = props.queueId === undefined ? undefined : `${props.queueId}:${changesTabOf(url)}`
      return h(ChangesView, {
        ...props.changes,
        tab,
        source,
        target: null,
        toolbarRefresh: false,
        snapshot,
        annotations: undefined,
        openFile: undefined,
        quoteCopy: CHAT_QUOTE_COPY,
        reviewQueueId,
        reconnect: NO_RECONNECT,
        useLenses: NO_LENSES,
        useExtensions: NO_EXTENSIONS,
        renderSlot: NO_SLOT,
        useStore: props.useStore,
        actions: props.actions,
        t: props.t,
      })
    }
  },
})

export type ReviewDetailPageFace = Pick<ReviewPageProps, 'useStore' | 'actions'>

export interface ForgeReviewDetailInjected extends ReviewSummaryFace {
  readonly hooks: {
    readonly locale: HostObservable<string>
    readonly pluginNavigation: HostObservable<boolean>
  }
  readonly openChangeRequest: (url: string, signal: AbortSignal) => HostStream<ForgeReviewChangeRequest>
  readonly subscribeReset: (listener: () => void) => () => void
  readonly actionsFor: (url: string, showChanges: () => void) => ChangeRequestActions
  readonly changes: ReviewChangesFace
  readonly chat: ReviewChatFace
  readonly quoteReview: (sessionId: SessionId, selection: ReviewSelection) => boolean
  readonly quoteThread: (sessionId: SessionId, thread: ForgeReviewThread, url: string, range: string | null) => boolean
  readonly openHostSettings: () => void
}

interface ReviewDetailPageViewData {
  readonly url: string
  readonly read: StreamRead<ForgeReviewChangeRequest>
  readonly tab: ReviewTab
  readonly statusHidden: boolean
  readonly now: number
  readonly locale: string
  readonly cardActions: ChangeRequestActions
  readonly conversationId: SessionId | undefined
  readonly onConversation: (sessionId: SessionId | null) => void
  readonly unseenQuotes: number
  readonly coarsePointer: boolean
}

export interface ForgeReviewDetailPageInput extends ReviewDetailPageViewData {
  readonly placement: 'page'
  readonly navigation: {
    readonly listHidden: boolean
    readonly onToggleList: () => void
    readonly onBack: () => void
  }
  readonly page: ReviewDetailPageFace
}

export interface ForgeReviewDetailTabInput {
  readonly url: string
  readonly placement: 'tab'
  readonly visible: boolean
  readonly tabId: string
}

export type ForgeReviewDetailInput = ForgeReviewDetailPageInput | ForgeReviewDetailTabInput
export type ReviewDetailPaneProps = FactoryComponentPropsOf<'forge.review.detail'>

type ReviewDetailServices = Pick<ReviewDetailPaneProps,
  'changes' | 'chat' | 'quoteReview' | 'quoteThread' | 'readDescription' | 'readActivity' | 'addComment'
  | 'openHostSettings' | 't' | 'usePluginNavigation' | 'renderSlot' | 'SessionProvider'>

const ReviewDetailView = defineComponent({
  name: 'ReviewDetailView',
  props: {
    url: { type: String, required: true },
    read: { type: Object as PropType<StreamRead<ForgeReviewChangeRequest>>, required: true },
    tab: { type: String as PropType<ReviewTab>, required: true },
    navigation: { type: Object as PropType<ForgeReviewDetailPageInput['navigation'] | undefined>, default: undefined },
    statusHidden: { type: Boolean, required: true },
    now: { type: Number, required: true },
    locale: { type: String, required: true },
    cardActions: { type: Object as PropType<ChangeRequestActions>, required: true },
    conversationId: { type: String as unknown as PropType<SessionId | undefined>, default: undefined },
    onConversation: { type: Function as PropType<(sessionId: SessionId | null) => void>, required: true },
    unseenQuotes: { type: Number, required: true },
    coarsePointer: { type: Boolean, required: true },
    useStore: { type: Function as PropType<ReviewPageProps['useStore']>, required: true },
    actions: { type: Object as PropType<ReviewPageProps['actions']>, required: true },
    services: { type: Object as PropType<ReviewDetailServices>, required: true },
    renderSlot: { type: Function as PropType<ReviewDetailPaneProps['renderSlot']>, required: true },
    SessionProvider: { type: Object as PropType<ReviewDetailPaneProps['SessionProvider']>, required: true },
    hostVisible: { type: Boolean, required: true },
    queueId: { type: String, default: undefined },
  },
  setup(props) {
    const hostSettings = props.services.usePluginNavigation(value => value)
    const conversation = useReviewConversation(
      () => props.read.frame.value,
      () => props.conversationId,
      props.onConversation,
      props.services.chat,
    )
    const quoteChanges = computed(() => {
      const quote = async (insert: (sessionId: SessionId) => boolean): Promise<boolean> => {
        const retained = await conversation.start()
        if (retained === undefined || !insert(retained.sessionId)) return false
        props.actions.quoted(props.url)
        return true
      }
      return {
        ...props.services.changes,
        addReviewToInput: async (selection: ReviewSelection) => await quote(sessionId => props.services.quoteReview(sessionId, selection)),
        addThreadToInput: async (thread: ForgeReviewThread, threadUrl: string, range: string | null) =>
          await quote(sessionId => props.services.quoteThread(sessionId, thread, threadUrl, range)),
      }
    })
    let changesRefresh: (() => void) | undefined
    const bindChanges: ChangesViewTab['actions']['bindCommands'] = (commands) => {
      changesRefresh = commands.refresh
      return () => { changesRefresh = undefined }
    }
    const detailActions = computed<ChangeRequestActions>(() => ({
      ...props.cardActions,
      retry: async () => {
        changesRefresh?.()
        await props.cardActions.retry()
      },
    }))

    return () =>
      h(ReviewDetail, {
        url: props.url,
        read: props.read,
        tab: props.tab,
        onTab: (value) => { props.actions.tabbed(value) },
        onOpenCommit: (sha) => { props.actions.openedCommit(props.url, sha) },
        navigation: props.navigation,
        statusHidden: props.statusHidden,
        onToggleStatus: () => { props.actions.toggledStatus() },
        now: props.now,
        locale: props.locale,
        actions: detailActions.value,
        readDescription: props.services.readDescription,
        readActivity: props.services.readActivity,
        addComment: props.services.addComment,
        onAddHost: hostSettings.value ? props.services.openHostSettings : undefined,
        renderChanges: frame =>
          h(ReviewChanges, {
            frame,
            visible: props.tab === 'changes' && props.hostVisible,
            bindCommands: bindChanges,
            changes: quoteChanges.value,
            queueId: props.queueId,
            useStore: props.useStore,
            actions: props.actions,
            t: props.services.t,
          }),
        renderChat: frame =>
          h(ReviewChat, {
            frame,
            sessionId: props.conversationId,
            conversation,
            onConversation: props.onConversation,
            chat: props.services.chat,
            renderSlot: props.renderSlot,
            SessionProvider: props.SessionProvider,
            t: props.services.t,
          }),
        unseenQuotes: props.unseenQuotes,
        coarsePointer: props.coarsePointer,
        t: props.services.t,
      })
  },
})

const ReviewTabDetail = defineComponent({
  name: 'ReviewTabDetail',
  inheritAttrs: false,
  setup(_props, { attrs }) {
    const p = attrs as unknown as Extract<ReviewDetailPaneProps, { placement: 'tab' }>
    const tab = p.useStore(state => state.tab)
    const statusHidden = p.useStore(state => state.statusHidden)
    const conversationId = p.useStore(state => state.conversations[p.url])
    const unseenQuotes = p.useStore(state => state.unseenQuotes[p.url] ?? 0)
    watch(() => p.url, (url) => { p.actions.select(url) }, { immediate: true })
    const read = useHostStream(p.openChangeRequest, () => p.url, p.subscribeReset)
    const locale = p.useLocale(value => value)
    const rawCoarsePointer = p.useMediaQuery('(pointer: coarse)') as unknown as MaybeRef<boolean>
    const coarsePointer = isRef(rawCoarsePointer) ? rawCoarsePointer : ref(rawCoarsePointer)
    const now = useMinuteClock()
    const onConversation = (sessionId: SessionId | null): void => { p.actions.conversed(p.url, sessionId) }
    const showChanges = (): void => { p.actions.tabbed('changes') }
    const cardActions = computed(() => p.actionsFor(p.url, showChanges))

    return () =>
      h(ReviewDetailView, {
        key: p.url,
        url: p.url,
        read,
        tab: tab.value,
        navigation: undefined,
        statusHidden: statusHidden.value,
        now: now.value,
        locale: locale.value,
        cardActions: cardActions.value,
        conversationId: conversationId.value,
        onConversation,
        unseenQuotes: unseenQuotes.value,
        coarsePointer: coarsePointer.value,
        useStore: p.useStore,
        actions: p.actions,
        services: p,
        renderSlot: p.renderSlot,
        SessionProvider: p.SessionProvider,
        hostVisible: p.visible,
        queueId: p.tabId,
      })
  },
})

/**
 * Render one occurrence of the review detail Factory.
 */
export const ReviewDetailPane = defineComponent({
  name: 'ReviewDetailPane',
  inheritAttrs: false,
  setup(_props, { attrs }) {
    return () => {
      const p = attrs as unknown as ReviewDetailPaneProps
      if (p.placement === 'tab') {
        return h(ReviewTabDetail, { key: p.url, ...p })
      }
      return h(ReviewDetailView, {
        key: p.url,
        url: p.url,
        read: p.read,
        tab: p.tab,
        navigation: p.navigation,
        statusHidden: p.statusHidden,
        now: p.now,
        locale: p.locale,
        cardActions: p.cardActions,
        conversationId: p.conversationId,
        onConversation: p.onConversation,
        unseenQuotes: p.unseenQuotes,
        coarsePointer: p.coarsePointer,
        useStore: p.page.useStore,
        actions: p.page.actions,
        services: p,
        renderSlot: p.renderSlot,
        SessionProvider: p.SessionProvider,
        hostVisible: true,
      })
    }
  },
})
