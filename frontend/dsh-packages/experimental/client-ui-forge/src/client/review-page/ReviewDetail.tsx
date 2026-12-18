/**
 * The review page's detail of one change request.
 */
import { computed, defineComponent, Fragment, h, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import type { PropType, Ref, VNodeChild } from 'vue'
import clsx from 'clsx'
import {
  Button, IconCheckOutlineRegular, IconChevronDownOutlineRegular, IconChevronLeftOutlineRegular, IconChevronUpOutlineRegular,
  IconCopyOutlineRegular, IconEllipsisOutlineRegular, MarkdownText, Menu, MenuItemButton, Tooltip, type MenuEntry,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {
  ChangeRequestActivity, ChangeRequestDescription, ChangeRequestSnapshot, ChangeRequestStateChange, ForgeDescription, ForgeFailure,
} from '@deepseek-ai/dsh-experimental-forge/types'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { ForgeReviewChangeRequest } from '../../types.ts'
import loading from '../ChangesLoading.module.css'
import { ChangeRequestPrimary, StatusMark, type ChangeRequestActions } from '../ChangeRequestCard.tsx'
import { openOnLabel } from '../forge-copy.ts'
import { formatAgo } from '../format.ts'
import { ChangeRequestGlyph, ForgeGlyph, ListPanelGlyph } from '../glyphs.tsx'
import { RefreshGlyph } from '../RefreshGlyph.tsx'
import type { StreamRead } from './host-stream.ts'
import type { ForgePanelKey, NS } from '../locales.ts'
import { useOverlayDismiss } from '../overlay-dismiss.ts'
import { descriptionMarkdown } from './review-lists.ts'
import type { ReviewTab } from './review-store.ts'
import { ReviewActivity } from './ReviewActivity.tsx'
import { ReviewLabels } from './ReviewLabels.tsx'
import { ActivitySkeleton, DescriptionSkeleton, HeaderSkeleton, StatusSkeleton } from './ReviewSkeleton.tsx'
import { ReviewStatus } from './ReviewStatus.tsx'
import { TONE_LABEL, type ChangeRequestTone } from '../status.ts'
import css from './ReviewPage.module.css'

type Translate = PropsLocale<typeof NS>['t']

const IMAGE_RENEWAL_MS = 30_000
const COPIED_MS = 1500

const FAILURE: Record<ForgeFailure['code'], ForgePanelKey> = {
  'not-found': 'reviewPage.notFound',
  'unauthenticated': 'change.failure.unauthenticated',
  'rate-limited': 'change.failure.rateLimited',
  'too-large': 'change.failure.unavailable',
  'stale': 'change.failure.unavailable',
  'unsupported': 'change.failure.unavailable',
  'tool-missing': 'change.failure.unavailable',
  'unavailable': 'change.failure.unavailable',
}

const TAB_ORDER: readonly ReviewTab[] = ['summary', 'changes', 'chat']
const DOCK_MIN = 800
const FOLD_AFTER = 48

type ScrolledTab = Exclude<ReviewTab, 'chat'>
type HeaderFolds = Readonly<Record<ReviewTab, boolean>>

interface FoldMemory {
  lowest: number | null
  byButton: boolean
}

const FOLD_ON_ENTRY = { summary: false, chat: true } as const satisfies Partial<HeaderFolds>

export interface ReviewSummaryFace {
  readonly readDescription: (url: string, signal: AbortSignal) => Promise<RemoteResult<ChangeRequestDescription>>
  readonly readActivity: (url: string, signal: AbortSignal) => Promise<RemoteResult<ChangeRequestActivity | null>>
  readonly addComment: (url: string, body: string) => Promise<RemoteResult<void>>
}

export interface ReviewDetailProps extends ReviewSummaryFace {
  readonly url: string
  readonly read: StreamRead<ForgeReviewChangeRequest>
  readonly tab: ReviewTab
  readonly onTab: (tab: ReviewTab) => void
  readonly onOpenCommit: (sha: string) => void
  readonly navigation?: {
    readonly listHidden: boolean
    readonly onToggleList: () => void
    readonly onBack: () => void
  } | undefined
  readonly statusHidden: boolean
  readonly onToggleStatus: () => void
  readonly now: number
  readonly locale: string
  readonly actions: ChangeRequestActions
  readonly onAddHost: (() => void) | undefined
  readonly renderChanges: (frame: ForgeReviewChangeRequest) => VNodeChild
  readonly renderChat: (frame: ForgeReviewChangeRequest) => VNodeChild
  readonly unseenQuotes: number
  readonly coarsePointer: boolean
  readonly t: Translate
}

function scrolledContent(tab: ScrolledTab, event: Event): HTMLElement | null {
  const target = event.target as HTMLElement
  if (tab === 'summary') return target === event.currentTarget ? target : null
  return target.hasAttribute('data-forge-changes-scroll') ? target : null
}

function useHeaderFold(tab: () => ReviewTab) {
  const folds = ref<HeaderFolds>({ ...FOLD_ON_ENTRY, changes: false })
  const memory: Record<ScrolledTab, FoldMemory> = {
    summary: { lowest: 0, byButton: false },
    changes: { lowest: 0, byButton: false },
  }

  watch(tab, () => {
    folds.value = { ...folds.value, ...FOLD_ON_ENTRY }
  })

  const folded = computed(() => folds.value[tab()])
  const setFolded = (next: boolean): void => {
    folds.value = { ...folds.value, [tab()]: next }
  }
  const toggle = (): void => {
    const currentTab = tab()
    if (currentTab !== 'chat') {
      const seen = memory[currentTab]
      if (folded.value) seen.lowest = null
      else seen.byButton = true
    }
    setFolded(!folded.value)
  }
  const scrolled = (event: Event): void => {
    const currentTab = tab()
    if (currentTab === 'chat') return
    const content = scrolledContent(currentTab, event)
    if (content === null) return
    const seen = memory[currentTab]
    const top = content.scrollTop
    if (folded.value) {
      if (top <= 0 && (!seen.byButton || content.scrollHeight > content.clientHeight)) {
        seen.lowest = 0
        setFolded(false)
      }
      return
    }
    const from = Math.min(seen.lowest ?? top, top)
    seen.lowest = from
    if (top > from + FOLD_AFTER && content.scrollHeight - window.innerHeight >= top) {
      seen.byButton = false
      setFolded(true)
    }
  }
  return { folded, toggle, scrolled }
}

interface DescriptionRead {
  readonly key: string
  readonly description: ChangeRequestDescription | null
  readonly failure: string | null
}

function useDescription(
  url: () => string,
  updatedAt: () => string | null,
  read: () => ReviewDetailProps['readDescription'],
) {
  const attempt = ref(0)
  const state = ref<DescriptionRead | null>(null)
  const key = computed(() => `${url()}\n${updatedAt() ?? ''}\n${attempt.value}`)

  watch(
    [url, key, read],
    ([currentUrl, currentKey, currentRead], _prev, onCleanup) => {
      const controller = new AbortController()
      void currentRead(currentUrl, controller.signal).then((result) => {
        if (controller.signal.aborted) return
        const prev = state.value
        state.value = result.ok
          ? { key: currentKey, description: result.value, failure: null }
          : {
            key: currentKey,
            description: prev?.key.startsWith(`${currentUrl}\n`) === true ? prev.description : null,
            failure: result.error.message,
          }
      })
      onCleanup(() => { controller.abort() })
    },
    { immediate: true },
  )

  watch(
    () => state.value?.description?.imagesExpireAt ?? null,
    (expireAt, _prev, onCleanup) => {
      if (expireAt === null) return
      const delay = Math.max(0, Date.parse(expireAt) - Date.now() - IMAGE_RENEWAL_MS)
      if (!Number.isFinite(delay)) return
      const timer = setTimeout(() => { attempt.value += 1 }, delay)
      onCleanup(() => { clearTimeout(timer) })
    },
    { immediate: true },
  )

  const current = computed(() => (state.value !== null && state.value.key.startsWith(`${url()}\n`) ? state.value : null))
  return {
    description: computed(() => current.value?.description ?? null),
    failure: computed(() => current.value?.failure ?? null),
    retry: () => { attempt.value += 1 },
  }
}

function usePanelRoom() {
  const element = ref<HTMLElement | null>(null)
  const wide = ref(false)
  let observer: ResizeObserver | undefined

  const attach = (el: unknown): void => {
    element.value = el instanceof HTMLElement ? el : null
  }

  watch(
    element,
    (el, _prev, onCleanup) => {
      observer?.disconnect()
      observer = undefined
      if (el === null) return
      wide.value = el.getBoundingClientRect().width >= DOCK_MIN
      observer = new ResizeObserver((entries) => {
        for (const entry of entries) for (const box of entry.borderBoxSize) wide.value = box.inlineSize >= DOCK_MIN
      })
      observer.observe(el)
      onCleanup(() => {
        observer?.disconnect()
        observer = undefined
      })
    },
    { flush: 'post' },
  )

  return { attach, wide }
}

const StatusRegion = defineComponent({
  name: 'ReviewStatusRegion',
  props: {
    region: { type: Object as PropType<Ref<HTMLElement | null>>, required: true },
    opener: { type: Object as PropType<Ref<HTMLElement | null>>, required: true },
  },
  setup(props, { slots }) {
    onBeforeUnmount(() => {
      if (props.region.value?.contains(document.activeElement) === true) {
        props.opener.value?.focus({ preventScroll: true })
      }
    })
    return () => slots.default?.()
  },
})

const MENU_STATES = ['draft', 'open', 'closed'] as const
const STATE_AFTER: Record<ChangeRequestStateChange, typeof MENU_STATES[number]> = {
  ready: 'open',
  reopen: 'open',
  draft: 'draft',
  close: 'closed',
}

const StateMenu = defineComponent({
  name: 'ReviewDetailStateMenu',
  props: {
    frame: { type: Object as PropType<ForgeReviewChangeRequest>, required: true },
    life: { type: String as PropType<ChangeRequestTone>, required: true },
    changes: { type: Array as PropType<readonly ChangeRequestStateChange[]>, required: true },
    name: { type: String, required: true },
    changeState: { type: Function as PropType<NonNullable<ChangeRequestActions['changeState']>>, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props, { slots }) {
    const open = ref(false)
    const closing = ref(false)
    const busy = ref(false)

    const close = (): void => {
      open.value = false
      closing.value = false
    }
    const run = (change: ChangeRequestStateChange): void => {
      close()
      busy.value = true
      void props.changeState(props.frame, change).finally(() => { busy.value = false })
    }
    const select = (id: string): void => {
      const change = props.changes.find(candidate => STATE_AFTER[candidate] === id)
      if (change === 'close') closing.value = true
      else if (change === undefined) closing.value = false
      else run(change)
    }

    return () => {
      const items: MenuEntry[] = MENU_STATES
        .filter(state => state === props.life || props.changes.some(change => STATE_AFTER[change] === state))
        .map(state => ({ id: state, label: props.t(TONE_LABEL[state]) }))

      return h(
        Menu,
        {
          open: open.value,
          onClose: close,
          portal: true,
          items,
          selectedId: closing.value ? 'closed' : props.life,
          onSelect: select,
          anchor: h(
            'button',
            {
              type: 'button',
              class: clsx(css.stateChip, css.stateChipButton),
              'data-tone': props.life,
              'aria-haspopup': 'menu',
              'aria-expanded': open.value,
              disabled: busy.value,
              'data-forge-review-state': '',
              onClick: () => { if (open.value) close(); else open.value = true },
            },
            [slots.default?.(), h(IconChevronDownOutlineRegular, { size: 12 })],
          ),
        },
        {
          default: () =>
            closing.value
              ? h(
                MenuItemButton,
                { separatorBefore: true, danger: true, onSelect: () => { run('close') } },
                { default: () => props.t('reviewPage.closeConfirm', { name: props.name }) },
              )
              : null,
        },
      )
    }
  },
})

function StateChip({ frame, snapshot, name, changeState, t }: {
  readonly frame: ForgeReviewChangeRequest
  readonly snapshot: ChangeRequestSnapshot
  readonly name: string
  readonly changeState: ChangeRequestActions['changeState']
  readonly t: Translate
}) {
  const life = snapshot.state === 'open' && snapshot.draft ? 'draft' : snapshot.state
  const changes = snapshot.stateChanges ?? []
  const body = [h(ChangeRequestGlyph, { tone: life, size: 14 }), t(TONE_LABEL[life])]
  if (changeState === undefined || changes.length === 0) {
    return h('span', { class: css.stateChip, 'data-tone': life }, body)
  }
  return h(StateMenu, { frame, life, changes, name, changeState, t }, { default: () => body })
}

const ReadyButton = defineComponent({
  name: 'ReviewDetailReadyButton',
  props: {
    frame: { type: Object as PropType<ForgeReviewChangeRequest>, required: true },
    markReady: { type: Function as PropType<NonNullable<ChangeRequestActions['markReady']>>, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    const busy = ref(false)
    const submit = (): void => {
      busy.value = true
      void props.markReady(props.frame).finally(() => { busy.value = false })
    }
    return () =>
      h(
        Button,
        { size: 'sm', variant: 'outline', className: css.readyAction, disabled: busy.value, onClick: submit },
        { default: () => props.t('change.markReady') },
      )
  },
})

const LinkActions = defineComponent({
  name: 'ReviewDetailLinkActions',
  props: {
    url: { type: String, required: true },
    forge: { type: Object as PropType<ForgeDescription | null>, default: null },
    actions: { type: Object as PropType<ChangeRequestActions>, required: true },
    onRefresh: { type: Function as PropType<() => void | Promise<void>>, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    const open = ref(false)
    const copied = ref(false)
    const refreshing = ref(false)

    watch(copied, (isCopied, _prev, onCleanup) => {
      if (!isCopied) return
      const timer = setTimeout(() => { copied.value = false }, COPIED_MS)
      onCleanup(() => { clearTimeout(timer) })
    })

    const copy = (): void => {
      props.actions.copyLink(props.url)
      copied.value = true
    }
    const refresh = (): void => {
      refreshing.value = true
      void Promise.resolve(props.onRefresh()).finally(() => { refreshing.value = false })
    }
    const select = (id: string): void => {
      open.value = false
      if (id === 'open') props.actions.openLink(props.url)
      else if (id === 'copy') copy()
      else refresh()
    }

    return () => {
      const openLabel = openOnLabel(props.t, props.forge?.label ?? null)
      const items: MenuEntry[] = [
        { id: 'open', label: openLabel },
        { id: 'copy', label: props.t('change.copy') },
        { id: 'refresh', label: props.t('reviewPage.refresh') },
      ]
      return h(Fragment, null, [
        h('span', { class: css.linkActions, 'data-forge-review-actions': '' }, [
          h(Tooltip, { label: openLabel, side: 'bottom' }, {
            default: () =>
              h('button', { type: 'button', class: css.iconButton, 'aria-label': openLabel, onClick: () => { props.actions.openLink(props.url) } }, [
                h(ForgeGlyph, { forge: props.forge?.forge ?? null, size: 16 }),
              ]),
          }),
          h(Tooltip, { label: props.t(copied.value ? 'reviewPage.copied' : 'reviewPage.copyLink'), side: 'bottom' }, {
            default: () =>
              h('button', { type: 'button', class: css.iconButton, 'aria-label': props.t('reviewPage.copyLink'), onClick: copy }, [
                copied.value ? h(IconCheckOutlineRegular, { size: 16, className: css.copied }) : h(IconCopyOutlineRegular, { size: 16 }),
              ]),
          }),
          h(Tooltip, { label: props.t('reviewPage.refresh'), side: 'bottom', align: 'end' }, {
            default: () =>
              h('button', { type: 'button', class: css.iconButton, 'aria-label': props.t('reviewPage.refresh'), onClick: refresh }, [
                h(RefreshGlyph, { busy: refreshing.value, size: 16 }),
              ]),
          }),
        ]),
        h('span', { class: css.moreAction }, [
          h(Menu, {
            open: open.value,
            onClose: () => { open.value = false },
            portal: true,
            align: 'end',
            anchor: h(Tooltip, { label: props.t('reviewPage.more'), side: 'bottom' }, {
              default: () =>
                h('button', {
                  type: 'button',
                  class: css.iconButton,
                  'aria-label': props.t('reviewPage.more'),
                  'aria-haspopup': 'menu',
                  'aria-expanded': open.value,
                  onClick: () => { open.value = !open.value },
                }, [h(IconEllipsisOutlineRegular, { size: 16 })]),
            }),
            items,
            onSelect: select,
          }),
        ]),
      ])
    }
  },
})

function renderSummary({ frame, snapshot, description, readActivity, addComment, onOpenChanges, onOpenCommit, now, actions, status, t }: {
  readonly frame: ForgeReviewChangeRequest
  readonly snapshot: ChangeRequestSnapshot
  readonly description: ReturnType<typeof useDescription>
  readonly readActivity: ReviewDetailProps['readActivity']
  readonly addComment: ReviewDetailProps['addComment']
  readonly onOpenChanges: () => void
  readonly onOpenCommit: ReviewDetailProps['onOpenCommit']
  readonly now: number
  readonly actions: ChangeRequestActions
  readonly status: VNodeChild
  readonly t: Translate
}) {
  const labels = {
    code: {
      copyLabel: t('reviewPage.markdown.copy'),
      copiedLabel: t('reviewPage.markdown.copied'),
      toolbarLabels: { codeLabel: t('reviewPage.markdown.code'), wrapLabel: t('reviewPage.markdown.wrap'), unwrapLabel: t('reviewPage.markdown.unwrap') },
    },
    footnotes: t('reviewPage.markdown.footnotes'),
  }
  const read = description.description.value
  const markdown = read === null ? null : descriptionMarkdown(read.body, read.images)
  return h('div', { class: clsx(css.summary, status !== null && css.summaryDocked) }, [
    h('div', { class: css.document }, [
      h('section', { 'aria-label': t('reviewPage.description') }, [
        markdown === null
          ? (description.failure.value === null
            ? DescriptionSkeleton()
            : h('div', { class: css.notice, role: 'status' }, [
              h('span', null, t('reviewPage.descriptionFailed', { message: description.failure.value })),
              h(Button, { size: 'sm', variant: 'outline', onClick: description.retry }, { default: () => t('retry') }),
            ]))
          : (markdown.trim() === ''
            ? h('p', { class: css.muted }, t('reviewPage.descriptionEmpty'))
            : h(MarkdownText, { text: markdown, labels, omitHtml: true })),
      ]),
      h(ReviewActivity, {
        url: frame.url,
        revision: `${snapshot.updatedAt}\n${frame.reviewRevision}`,
        forge: frame.forge?.label ?? null,
        read: readActivity,
        comment: addComment,
        onOpenChanges,
        onOpenCommit,
        openLink: actions.openLink,
        now,
        markdown: labels,
        t,
      }),
    ]),
    status,
  ])
}

/**
 * Render the detail of one change request.
 */
export const ReviewDetail = defineComponent({
  name: 'ReviewDetail',
  props: {
    url: { type: String, required: true },
    read: { type: Object as PropType<StreamRead<ForgeReviewChangeRequest>>, required: true },
    tab: { type: String as PropType<ReviewTab>, required: true },
    onTab: { type: Function as PropType<(tab: ReviewTab) => void>, required: true },
    onOpenCommit: { type: Function as PropType<(sha: string) => void>, required: true },
    navigation: { type: Object as PropType<ReviewDetailProps['navigation']>, default: undefined },
    statusHidden: { type: Boolean, required: true },
    onToggleStatus: { type: Function as PropType<() => void>, required: true },
    now: { type: Number, required: true },
    locale: { type: String, required: true },
    actions: { type: Object as PropType<ChangeRequestActions>, required: true },
    readDescription: { type: Function as PropType<ReviewDetailProps['readDescription']>, required: true },
    readActivity: { type: Function as PropType<ReviewDetailProps['readActivity']>, required: true },
    addComment: { type: Function as PropType<ReviewDetailProps['addComment']>, required: true },
    onAddHost: { type: Function as PropType<(() => void) | undefined>, default: undefined },
    renderChanges: { type: Function as PropType<ReviewDetailProps['renderChanges']>, required: true },
    renderChat: { type: Function as PropType<ReviewDetailProps['renderChat']>, required: true },
    unseenQuotes: { type: Number, required: true },
    coarsePointer: { type: Boolean, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    const description = useDescription(() => props.url, () => props.read.frame.value?.snapshot?.updatedAt ?? null, () => props.readDescription)
    const fold = useHeaderFold(() => props.tab)
    const foldId = useId()
    const room = usePanelRoom()
    const docks = computed(() => props.tab === 'summary' && room.wide.value)
    const floating = ref(false)
    const statusToggle = ref<HTMLButtonElement | null>(null)
    const statusFloat = ref<HTMLDivElement | null>(null)
    const statusDock = ref<HTMLElement | null>(null)
    const statusId = useId()

    const closeFloating = (): void => { floating.value = false }
    const dismiss = useOverlayDismiss(() => !docks.value && floating.value, closeFloating, statusFloat, statusToggle)

    watch([() => props.tab, docks], () => { floating.value = false })

    const retryDetail = (): void => {
      if (props.read.stopped.value !== null) props.read.retry()
      else void props.actions.retry()
    }
    const openDetail = (): void => { props.actions.openLink(props.url) }
    const openChanges = (): void => { props.onTab('changes') }

    return () => {
      const frame = props.read.frame.value
      const snapshot = frame?.snapshot ?? null
      const statusShown = docks.value ? !props.statusHidden : floating.value

      let listToggle: VNodeChild = null
      if (props.navigation !== undefined) {
        const nav = props.navigation
        const pageName = h('span', { class: css.pageName }, props.t('reviewPage.title'))
        const actionText = (text: string) => h(Fragment, null, [' ', h('span', { class: css.visuallyHidden }, text)])
        const toggleLabel = props.t(nav.listHidden ? 'reviewPage.showList' : 'reviewPage.hideList')
        listToggle = h(Fragment, null, [
          h('button', { type: 'button', class: clsx(css.iconButton, css.backButton, css.namedButton), onClick: nav.onBack }, [
            h(IconChevronLeftOutlineRegular, { size: 16 }),
            pageName,
            actionText(props.t('reviewPage.back')),
          ]),
          h(Tooltip, { label: toggleLabel, side: 'bottom' }, {
            default: () =>
              h('button', {
                type: 'button',
                class: clsx(css.iconButton, css.listToggle, nav.listHidden && css.namedButton),
                'aria-pressed': !nav.listHidden,
                onClick: nav.onToggleList,
              }, [
                h(ListPanelGlyph),
                nav.listHidden ? pageName : null,
                actionText(toggleLabel),
              ]),
          }),
        ])
      }

      const forge = frame?.forge ?? null
      if (frame === undefined || snapshot === null) {
        const failure = frame?.update !== undefined && frame.update !== null && 'failure' in frame.update ? frame.update.failure : undefined
        const stoppedVal = props.read.stopped.value
        const stopped = stoppedVal !== null
        const links = h(LinkActions, { url: props.url, forge, actions: props.actions, onRefresh: stopped ? props.read.retry : props.actions.retry, t: props.t })
        if (!stopped && failure === undefined) {
          return h('div', { class: css.detail, 'data-forge-review-detail': props.url, 'aria-busy': 'true' }, [
            h('span', { class: css.visuallyHidden, role: 'status' }, props.t('reviewPage.detailLoading')),
            h('header', { class: css.detailHeader }, [
              h('div', { class: css.detailBar }, [
                listToggle,
                h('span', { class: clsx(loading.fill, css.skeletonChip), 'aria-hidden': 'true' }),
                h('span', { class: clsx(loading.fill, css.skeletonRepository), 'aria-hidden': 'true' }),
                h('span', { class: css.labelsSlot }),
                h('span', { class: css.headerActions }, [links]),
              ]),
              HeaderSkeleton(),
            ]),
            h('div', { ref: room.attach, class: css.panel }, [
              h('div', { class: clsx(css.summary, room.wide.value && !props.statusHidden && css.summaryDocked) }, [
                h('div', { class: css.document }, [
                  h('section', { 'aria-label': props.t('reviewPage.description') }, [DescriptionSkeleton()]),
                  h('section', { class: css.activity, 'aria-label': props.t('reviewPage.activity') }, [ActivitySkeleton()]),
                ]),
                room.wide.value && !props.statusHidden ? StatusSkeleton() : null,
              ]),
            ]),
          ])
        }
        let body: VNodeChild
        if (stoppedVal?.code === 'forgePanel/unrecognized-url') {
          body = [
            h('p', { class: css.emptyTitle }, props.t('reviewPage.unrecognized')),
            h('p', { class: css.emptyHint }, props.t('reviewPage.unrecognizedHint')),
            props.onAddHost !== undefined
              ? h('div', { class: css.actions }, [h(Button, { size: 'sm', variant: 'outline', onClick: props.onAddHost }, { default: () => props.t('reviewPage.addHost') })])
              : null,
          ]
        } else {
          body = [
            h('p', { class: css.emptyTitle }, failure === undefined ? props.t('reviewPage.loadFailed') : props.t(FAILURE[failure.code])),
            failure !== undefined && failure.message !== '' ? h('p', { class: css.emptyHint }, failure.message) : null,
            h('div', { class: css.actions }, [
              h(Button, { size: 'sm', variant: 'outline', onClick: retryDetail }, { default: () => props.t('retry') }),
              h(Button, { size: 'sm', variant: 'outline', onClick: openDetail }, { default: () => openOnLabel(props.t, forge?.label ?? null) }),
            ]),
          ]
        }
        return h('div', { class: css.detail, 'data-forge-review-detail': props.url }, [
          h('div', { class: css.detailBar }, [listToggle, h('span', { class: css.headerActions }, [links])]),
          h('div', { class: css.centered, role: 'status' }, body),
        ])
      }

      const { repository, number } = frame.ref
      const name = props.t('change.number', { number })
      const created = description.description.value === null ? undefined : formatAgo(description.description.value.createdAt, props.now, props.t)
      const updated = formatAgo(snapshot.updatedAt, props.now, props.t)
      const statusLabel = props.t('change.status')
      const blocks = h(ReviewStatus, {
        frame,
        snapshot,
        name,
        now: props.now,
        actions: props.actions,
        locale: props.locale,
        coarsePointer: props.coarsePointer,
        t: props.t,
      })
      const docked = docks.value && !props.statusHidden
        ? h(StatusRegion, { region: statusDock, opener: statusToggle }, {
          default: () => h('aside', { ref: statusDock, id: statusId, class: css.facts, 'aria-label': props.t('reviewPage.status') }, [blocks]),
        })
        : null
      const toggleStatus = (): void => {
        if (docks.value) props.onToggleStatus()
        else floating.value = !floating.value
      }
      const tabLabel = (value: ReviewTab): VNodeChild => {
        if (value === 'changes') {
          return h(Fragment, null, [
            props.t('reviewPage.tab.changes'),
            h('span', { class: css.added }, `+${snapshot.additions.toLocaleString(props.locale)}`),
            h('span', { class: css.deleted }, `−${snapshot.deletions.toLocaleString(props.locale)}`),
          ])
        }
        if (value === 'summary') return props.t('reviewPage.tab.summary')
        return h(Fragment, null, [
          props.t('reviewPage.tab.chat'),
          props.unseenQuotes > 0
            ? h('span', { class: css.tabBadge, 'aria-label': props.t('reviewPage.chatQuotes', { count: props.unseenQuotes }) }, props.unseenQuotes)
            : null,
        ])
      }
      const foldLabel = props.t(fold.folded.value ? 'reviewPage.unfoldHeader' : 'reviewPage.foldHeader')

      return h('div', { class: css.detail, 'data-forge-review-detail': props.url }, [
        h('header', { class: css.detailHeader, 'data-folded': fold.folded.value ? '' : undefined }, [
          h('div', { class: css.detailBar }, [
            listToggle,
            StateChip({ frame, snapshot, name, changeState: props.actions.changeState, t: props.t }),
            h(
              'a',
              {
                class: css.repository,
                href: snapshot.url,
                target: '_blank',
                rel: 'noreferrer',
                onClick: (event: MouseEvent) => { event.preventDefault(); props.actions.openLink(snapshot.url) },
              },
              [
                h('span', { class: css.repositoryName }, `${repository.owner}/${repository.name}`),
                h('span', { class: css.number }, name),
              ],
            ),
            h('span', { class: css.labelsSlot }, [
              description.description.value !== null
                ? h(ReviewLabels, {
                  labels: description.description.value.labels,
                  truncated: description.description.value.labelsTruncated,
                  t: props.t,
                })
                : null,
            ]),
            h('span', { class: css.headerActions }, [
              snapshot.state === 'open' && snapshot.draft
                ? (props.actions.markReady !== undefined
                  ? h('div', { class: css.primary }, [h(ReadyButton, { frame, markReady: props.actions.markReady, t: props.t })])
                  : null)
                : h(ChangeRequestPrimary, { entry: frame, snapshot, name, actions: props.actions, className: css.primary, blocked: true, t: props.t }),
              h(LinkActions, { url: snapshot.url, forge, actions: props.actions, onRefresh: props.actions.retry, t: props.t }),
              h(Tooltip, { label: foldLabel, side: 'bottom', align: 'end' }, {
                default: () =>
                  h('button', {
                    type: 'button',
                    class: clsx(css.iconButton, css.foldToggle),
                    'aria-label': foldLabel,
                    'aria-expanded': !fold.folded.value,
                    'aria-controls': foldId,
                    'data-forge-review-header-fold': '',
                    onClick: fold.toggle,
                  }, [fold.folded.value ? h(IconChevronDownOutlineRegular, { size: 16 }) : h(IconChevronUpOutlineRegular, { size: 16 })]),
              }),
            ]),
          ]),
          h('div', { class: css.headerFold, id: foldId }, [
            h('div', { class: css.headerFoldBody }, [
              h('h1', { class: css.detailTitle }, snapshot.title),
              h('div', { class: css.detailMeta }, [
                snapshot.author !== null ? h('span', null, snapshot.author) : null,
                created !== undefined
                  ? h(Fragment, null, [h('span', { 'aria-hidden': 'true' }, '·'), h('span', null, props.t('reviewPage.created', { time: created }))])
                  : null,
                updated !== undefined
                  ? h(Fragment, null, [h('span', { 'aria-hidden': 'true' }, '·'), h('span', null, props.t('reviewPage.updated', { time: updated }))])
                  : null,
                h('span', { 'aria-hidden': 'true' }, '·'),
                h('span', { class: css.branches }, `${snapshot.headBranch} → ${snapshot.baseBranch}`),
              ]),
            ]),
          ]),
          h('div', { class: css.tabRow }, [
            h(
              'div',
              { class: css.tabs, role: 'tablist', 'aria-label': props.t('reviewPage.tabs') },
              TAB_ORDER.map(value =>
                h('button', {
                  key: value,
                  type: 'button',
                  role: 'tab',
                  class: css.tab,
                  'aria-selected': props.tab === value,
                  id: `forge-review-tab-${value}`,
                  'aria-controls': 'forge-review-panel',
                  onClick: () => { props.onTab(value) },
                }, [tabLabel(value)]),
              ),
            ),
            h(Tooltip, { label: statusLabel, side: 'bottom', align: 'end', portal: true, delayMs: 500, disabled: statusShown }, {
              default: () =>
                h('button', {
                  ref: statusToggle,
                  type: 'button',
                  class: css.statusToggle,
                  'aria-label': statusLabel,
                  'aria-expanded': statusShown,
                  'aria-controls': statusShown ? statusId : undefined,
                  'data-forge-review-status-toggle': docks.value ? 'docked' : 'floating',
                  onClick: toggleStatus,
                  onPointerdownCapture: dismiss.onPointerDownCapture,
                  onKeydown: dismiss.onKeyDown,
                }, [h(StatusMark, { snapshot })]),
            }),
          ]),
        ]),
        h('div', { class: css.panelHost }, [
          h('div', {
            ref: room.attach,
            class: clsx(css.panel, props.tab !== 'summary' && css.panelFill),
            role: 'tabpanel',
            id: 'forge-review-panel',
            'aria-labelledby': `forge-review-tab-${props.tab}`,
            onScrollCapture: fold.scrolled,
          }, [
            props.tab === 'summary'
              ? renderSummary({
                frame,
                snapshot,
                description,
                readActivity: props.readActivity,
                addComment: props.addComment,
                onOpenChanges: openChanges,
                onOpenCommit: props.onOpenCommit,
                now: props.now,
                actions: props.actions,
                status: docked,
                t: props.t,
              })
              : null,
            h('div', { class: css.changes, hidden: props.tab !== 'changes' }, [props.renderChanges(frame)]),
            props.tab === 'chat' ? props.renderChat(frame) : null,
          ]),
          !docks.value && floating.value
            ? h(StatusRegion, { region: statusFloat, opener: statusToggle }, {
              default: () =>
                h('div', {
                  ref: statusFloat,
                  id: statusId,
                  class: css.statusFloat,
                  role: 'group',
                  'aria-label': props.t('reviewPage.status'),
                  tabindex: -1,
                  'data-forge-review-status-float': '',
                  onPointerdownCapture: dismiss.onPointerDownCapture,
                  onKeydown: dismiss.onKeyDown,
                }, [blocks]),
            })
            : null,
        ]),
      ])
    }
  },
})
