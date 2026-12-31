/**
 * The review page: the signed-in user's change requests beside the one the reader shows in full.
 */
import { computed, defineComponent, h, isRef, ref, watch, type MaybeRef } from 'vue'
import clsx from 'clsx'
import type {
  GlobalStandardProps, HostObservable, InjectFace, PropsLocale, PropsRenderFactories, PropsStore,
} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-responsive/client'
import type { ForgeReviewChangeRequest, ForgeReviewFrame, ForgeReviewQuery } from '../../types.ts'
import type { ChangeRequestActions } from '../ChangeRequestCard.tsx'
import type { ChangesTabInjected } from '../ChangesTab.tsx'
import { useHostStream } from './host-stream.ts'
import type { NS } from '../locales.ts'
import { useMinuteClock } from '../minute-clock.ts'
import { ReviewList } from './ReviewList.tsx'
import { reviewAuthors, reviewListsComplete, reviewRepositories, scopeRepository, type ReviewScope } from './review-lists.ts'
import type { createReviewStore, ReviewView } from './review-store.ts'
import type { HostStream } from '../source.ts'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ChangeRequestState, ForgeViewerFilter, ForgeViewerOrder } from '@deepseek-ai/dsh-experimental-forge/types'
import css from './ReviewPage.module.css'

export type ReviewChangesFace = Omit<ChangesTabInjected,
  'keyedHooks' | 'hooks' | 'reconnect' | 'addReviewToInput' | 'addThreadToInput' | 'changeActions'>

export interface ReviewPageInjected {
  readonly hooks: {
    readonly locale: HostObservable<string>
    readonly pluginNavigation: HostObservable<boolean>
  }
  readonly openLists: (query: ForgeReviewQuery, signal: AbortSignal) => HostStream<ForgeReviewFrame>
  readonly openChangeRequest: (url: string, signal: AbortSignal) => HostStream<ForgeReviewChangeRequest>
  readonly subscribeReset: (listener: () => void) => () => void
  readonly refresh: () => Promise<void>
  readonly openHostSettings: () => void
  readonly actionsFor: (url: string, showChanges: () => void) => ChangeRequestActions
  readonly copyText: (text: string) => void
}

export type ReviewPageProps = InjectFace<ReviewPageInjected> & PropsStore<ReturnType<typeof createReviewStore>>
  & PropsLocale<typeof NS> & Pick<GlobalStandardProps, 'useMediaQuery'> & PropsRenderFactories

/**
 * Render the review page.
 */
export const ReviewPage = defineComponent({
  name: 'ForgeReviewPage',
  inheritAttrs: false,
  setup(_props, { attrs }) {
    const props = attrs as unknown as ReviewPageProps
    const locale = props.useLocale(value => value)
    const rawCoarsePointer = props.useMediaQuery('(pointer: coarse)') as unknown as MaybeRef<boolean>
    const coarsePointer = isRef(rawCoarsePointer) ? rawCoarsePointer : ref(rawCoarsePointer)
    const now = useMinuteClock()
    const selected = props.useStore(state => state.selected)
    const tab = props.useStore(state => state.tab)
    const listHidden = props.useStore(state => state.listHidden)
    const statusHidden = props.useStore(state => state.statusHidden)
    const folded = props.useStore(state => state.folded)
    const scope = props.useStore(state => state.scope)
    const repository = computed(() => scopeRepository(scope.value))
    const repositories = props.useStore(state => state.repositories)
    const query = props.useStore(state => state.query)
    const directOnly = props.useStore(state => state.directOnly)
    const states = props.useStore(state => state.states)
    const order = props.useStore(state => state.order)
    const author = props.useStore(state => state.author)
    const authors = props.useStore(state => state.authors)
    const view = props.useStore(state => state.view)
    const unseenQuotes = props.useStore(state => (state.selected === null ? 0 : state.unseenQuotes[state.selected] ?? 0))
    const conversation = props.useStore(state => (state.selected === null ? undefined : state.conversations[state.selected]))

    const listsKey = computed(() => {
      const repo = repository.value
      const place = repo === null ? null : [repo.host, repo.owner, repo.name]
      return JSON.stringify([place, states.value, order.value, author.value])
    })
    const openScoped = (_key: string, signal: AbortSignal) =>
      props.openLists({ repository: repository.value, states: states.value, order: order.value, author: author.value }, signal)
    const lists = useHostStream(openScoped, () => listsKey.value, props.subscribeReset)
    const hostSettings = props.usePluginNavigation(value => value)

    watch(
      [repository, author, lists.frame],
      ([repo, auth, listsFrame]) => {
        if (repo !== null || auth !== null || listsFrame === undefined) return
        props.actions.listed(reviewRepositories(listsFrame), reviewAuthors(listsFrame), reviewListsComplete(listsFrame))
      },
      { immediate: true },
    )

    const detail = useHostStream(props.openChangeRequest, () => selected.value, props.subscribeReset)
    const refreshing = ref(false)
    const startRefresh = (): void => {
      if (refreshing.value) return
      refreshing.value = true
      void props.refresh().finally(() => { refreshing.value = false })
    }
    const showChanges = (): void => { props.actions.tabbed('changes') }
    const cardActions = computed(() => (selected.value === null ? null : props.actionsFor(selected.value, showChanges)))

    return () => {
      const sel = selected.value
      const ca = cardActions.value
      const onConversation = sel === null
        ? null
        : (sessionId: SessionId | null) => { props.actions.conversed(sel, sessionId) }

      return h('div', { class: css.root, 'data-forge-review-page': '' }, [
        h('div', { class: clsx(css.page, listHidden.value && sel !== null && css.pageListHidden, sel !== null && css.pageDetail) }, [
          h(ReviewList, {
            frame: lists.frame.value,
            stopped: lists.stopped.value,
            selected: sel,
            query: query.value,
            scope: scope.value,
            repositories: repositories.value,
            directOnly: directOnly.value,
            states: states.value,
            order: order.value,
            author: author.value,
            authors: authors.value,
            onToggleState: (value: ChangeRequestState) => { props.actions.toggledState(value) },
            onOrder: (value: ForgeViewerOrder) => { props.actions.ordered(value) },
            onAuthor: (value: string | null) => { props.actions.authoredBy(value) },
            folded: folded.value,
            refreshing: refreshing.value,
            now: now.value,
            onSelect: (next: string) => { props.actions.select(next) },
            onSearch: (value: string) => { props.actions.searched(value) },
            onScope: (value: ReviewScope | null) => { props.actions.scopedTo(value) },
            onToggleDirect: () => { props.actions.toggledDirect() },
            view: view.value,
            onView: (value: ReviewView) => { props.actions.viewed(value) },
            onFold: (filter: ForgeViewerFilter) => { props.actions.folded(filter) },
            onRefresh: startRefresh,
            onRetry: lists.retry,
            copyText: props.copyText,
            onOpenSettings: hostSettings.value ? props.openHostSettings : undefined,
            t: props.t,
          }),
          sel === null || ca === null || onConversation === null
            ? h('div', { class: clsx(css.detail, css.placeholder) }, [
              h('div', { class: css.centered }, [
                h('p', { class: css.emptyTitle }, props.t('reviewPage.select')),
                h('p', { class: css.emptyHint }, props.t('reviewPage.selectHint')),
              ]),
            ])
            : props.renderFactorySlot('forge.review.detail', {
              url: sel,
              placement: 'page',
              read: detail,
              tab: tab.value,
              navigation: {
                listHidden: listHidden.value,
                onToggleList: () => { props.actions.toggledList() },
                onBack: () => { props.actions.select(null) },
              },
              statusHidden: statusHidden.value,
              now: now.value,
              locale: locale.value,
              cardActions: ca,
              conversationId: conversation.value,
              onConversation,
              unseenQuotes: unseenQuotes.value,
              coarsePointer: coarsePointer.value,
              page: { useStore: props.useStore, actions: props.actions },
            }),
        ]),
      ])
    }
  },
})
