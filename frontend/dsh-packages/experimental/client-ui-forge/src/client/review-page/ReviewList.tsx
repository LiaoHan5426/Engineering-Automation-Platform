/**
 * The review page's list column: search, filters, foldable sections, and host failures.
 */
import { computed, defineComponent, Fragment, h, ref } from 'vue'
import type { PropType, VNodeChild } from 'vue'
import clsx from 'clsx'
import {
  Button, HoverCard, IconCheckOutlineRegular, IconChevronDownOutlineRegular, IconChevronsUpDownOutlineRegular, IconEditOutlineRegular,
  IconFlatListOutlineRegular, IconFolderCloseRegular,
  IconLayersOutlineRegular, IconSearchOutlineRegular, IconSlidersTwoOutlineRegular, IconUserOutlineRegular, IconUsersOutlineRegular,
  Input, MarqueeText, Menu, Tooltip, useHoverMarquee, type MenuEntry,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { TextSearchIndex } from '@deepseek-ai/dsh-util-text-search'
import type { ChangeRequestState, ForgeViewerFilter, ForgeViewerOrder } from '@deepseek-ai/dsh-experimental-forge/types'
import type { ForgeReviewFrame } from '../../types.ts'
import { formatAgo, formatShortAgo } from '../format.ts'
import { ChangeRequestGlyph } from '../glyphs.tsx'
import type { ForgePanelKey, NS } from '../locales.ts'
import { RefreshGlyph } from '../RefreshGlyph.tsx'
import { CopyCommandButton } from '../CopyCommandButton.tsx'
import { toolMissingText } from '../forge-tools.ts'
import {
  mergeAuthors, mergeRepositories, pastedUrl, REVIEW_ORDERS, REVIEW_STATES, reviewAuthors, reviewFailures, reviewHint, reviewRepositories,
  reviewSearchKeys, reviewSections, sameScope, scopeRepository, summaryChecks, summaryTime, summaryTone,
  type ReviewHostFailure, type ReviewItem, type ReviewRepository, type ReviewScope, type ReviewSection,
} from './review-lists.ts'
import type { ReviewView } from './review-store.ts'
import loading from '../ChangesLoading.module.css'
import css from './ReviewPage.module.css'

type Translate = PropsLocale<typeof NS>['t']

const SECTION: Record<ForgeViewerFilter, ForgePanelKey> = {
  'review-requested': 'reviewPage.section.reviewRequested',
  'authored': 'reviewPage.section.authored',
  'involved': 'reviewPage.section.involved',
}

const STATE: Record<ChangeRequestState, ForgePanelKey> = {
  open: 'change.state.open', merged: 'change.state.merged', closed: 'change.state.closed',
}

const ORDER: Record<ForgeViewerOrder, ForgePanelKey> = {
  updated: 'reviewPage.order.updated', newest: 'reviewPage.order.newest', oldest: 'reviewPage.order.oldest',
}

export interface ReviewListProps {
  readonly frame: ForgeReviewFrame | undefined
  readonly stopped: { readonly code: string; readonly message: string } | null
  readonly selected: string | null
  readonly query: string
  readonly scope: ReviewScope | null
  readonly directOnly: boolean
  readonly states: readonly ChangeRequestState[]
  readonly order: ForgeViewerOrder
  readonly author: string | null
  readonly authors: readonly string[]
  readonly onToggleState: (state: ChangeRequestState) => void
  readonly onOrder: (order: ForgeViewerOrder) => void
  readonly onAuthor: (author: string | null) => void
  readonly folded: Partial<Record<ForgeViewerFilter, boolean>>
  readonly refreshing: boolean
  readonly now: number
  readonly onSelect: (url: string) => void
  readonly onSearch: (query: string) => void
  readonly repositories: readonly ReviewRepository[]
  readonly onScope: (scope: ReviewScope | null) => void
  readonly onToggleDirect: () => void
  readonly view: ReviewView
  readonly onView: (view: ReviewView) => void
  readonly onFold: (filter: ForgeViewerFilter) => void
  readonly onRefresh: () => void
  readonly onRetry: () => void
  readonly copyText: (text: string) => void
  readonly onOpenSettings: (() => void) | undefined
  readonly t: Translate
}

function chosenLabel(text: string, chosen: boolean, nested = false) {
  return h('span', { class: css.menuRow, 'data-chosen': chosen ? '' : undefined }, [
    h('span', { class: nested ? css.menuNested : undefined }, text),
    chosen ? h(IconCheckOutlineRegular, { size: 14, className: css.menuCheck }) : null,
  ])
}

function showsDefault(states: readonly ChangeRequestState[], author: string | null): boolean {
  return author === null && states.length === 1 && states[0] === 'open'
}

const FilterMenu = defineComponent({
  name: 'ReviewListFilterMenu',
  props: {
    frame: { type: Object as PropType<ForgeReviewFrame | undefined>, default: undefined },
    scope: { type: Object as PropType<ReviewScope | null>, default: null },
    repositories: { type: Array as PropType<readonly ReviewRepository[]>, required: true },
    directOnly: { type: Boolean, required: true },
    view: { type: String as PropType<ReviewView>, required: true },
    states: { type: Array as PropType<readonly ChangeRequestState[]>, required: true },
    order: { type: String as PropType<ForgeViewerOrder>, required: true },
    author: { type: String as PropType<string | null>, default: null },
    authors: { type: Array as PropType<readonly string[]>, required: true },
    onScope: { type: Function as PropType<ReviewListProps['onScope']>, required: true },
    onToggleDirect: { type: Function as PropType<ReviewListProps['onToggleDirect']>, required: true },
    onView: { type: Function as PropType<ReviewListProps['onView']>, required: true },
    onToggleState: { type: Function as PropType<ReviewListProps['onToggleState']>, required: true },
    onOrder: { type: Function as PropType<ReviewListProps['onOrder']>, required: true },
    onAuthor: { type: Function as PropType<ReviewListProps['onAuthor']>, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    const open = ref(false)
    const close = (): void => { open.value = false }

    return () => {
      const repository = scopeRepository(props.scope)
      const offered = mergeRepositories(props.repositories, reviewRepositories(props.frame), repository === null ? [] : [repository])
      const hosts = [...new Set(offered.map(item => item.host))]
      const reading = props.repositories.length === 0 && (props.frame === undefined || props.frame.reading)
      const choices: ReviewScope[] = []
      const choice = (value: ReviewScope, text: string, nested: boolean): MenuEntry =>
        ({ id: `scope:${choices.push(value) - 1}`, label: chosenLabel(text, sameScope(value, props.scope), nested) })
      const all = props.t('reviewPage.filter.allRepositories')
      const writers = mergeAuthors(props.authors, reviewAuthors(props.frame), props.author === null ? [] : [props.author])
      const everyone = props.t('reviewPage.filter.allAuthors')
      const valued = (text: string, value: string) =>
        h('span', { class: css.menuRow }, [h('span', null, text), h('span', { class: css.menuValue }, value)])
      const items: MenuEntry[] = [
        { type: 'label', id: 'view', text: props.t('reviewPage.filter.view') },
        { id: 'view:detailed', label: props.t('reviewPage.filter.detailed'), icon: h(IconLayersOutlineRegular) },
        { id: 'view:compact', label: props.t('reviewPage.filter.compact'), icon: h(IconFlatListOutlineRegular) },
        { type: 'separator', id: 'order-separator' },
        { type: 'label', id: 'order-label', text: props.t('reviewPage.filter.order') },
        {
          id: 'order',
          icon: h(IconChevronsUpDownOutlineRegular),
          label: valued(props.t('reviewPage.filter.sort'), props.t(ORDER[props.order])),
          submenu: REVIEW_ORDERS.map(name => ({ id: `order:${name}`, label: chosenLabel(props.t(ORDER[name]), name === props.order) })),
        },
        { type: 'separator', id: 'state-separator' },
        { type: 'label', id: 'state-label', text: props.t('reviewPage.filter.state') },
        ...REVIEW_STATES.map((name): MenuEntry => ({
          id: `state:${name}`,
          label: props.t(STATE[name]),
          icon: h(ChangeRequestGlyph, { tone: name, tinted: false, size: 16 }),
        })),
        { type: 'separator', id: 'repository-separator' },
        { type: 'label', id: 'repository-label', text: props.t('reviewPage.filter.repository') },
        {
          id: 'repository',
          icon: h(IconFolderCloseRegular),
          label: h('span', { class: css.menuRow }, [
            h('span', null, props.t('reviewPage.filter.repository')),
            h(
              'span',
              { class: css.menuValue },
              props.scope === null ? all : repository === null ? props.scope.host : `${repository.owner}/${repository.name}`,
            ),
          ]),
          submenu: [
            { id: 'scope:', label: chosenLabel(all, props.scope === null) },
            { type: 'separator', id: 'repo-separator' },
            ...hosts.flatMap(host => [
              ...(hosts.length > 1 ? [choice({ host }, host, false)] : []),
              ...offered.filter(item => item.host === host).map(item => choice(item, `${item.owner}/${item.name}`, hosts.length > 1)),
            ]),
            ...(reading ? [{ type: 'label' as const, id: 'repo-reading', text: props.t('reviewPage.loading') }] : []),
          ],
        },
        { type: 'separator', id: 'author-separator' },
        { type: 'label', id: 'author-label', text: props.t('reviewPage.filter.author') },
        {
          id: 'author',
          icon: h(IconEditOutlineRegular),
          label: valued(props.t('reviewPage.filter.author'), props.author ?? everyone),
          submenu: [
            { id: 'author:', label: chosenLabel(everyone, props.author === null) },
            { type: 'separator', id: 'author-list-separator' },
            ...writers.map((name, at) => ({ id: `author:${at}`, label: chosenLabel(name, name === props.author) })),
          ],
        },
        { type: 'separator', id: 'requests-separator' },
        { type: 'label', id: 'requests', text: props.t('reviewPage.filter.requests') },
        { id: 'requests:all', label: props.t('reviewPage.filter.teamRequests'), icon: h(IconUsersOutlineRegular) },
        { id: 'requests:direct', label: props.t('reviewPage.filter.directOnly'), icon: h(IconUserOutlineRegular) },
      ]
      const active = props.scope !== null || props.directOnly || !showsDefault(props.states, props.author)
      const select = (id: string): void => {
        const [kind = '', value = ''] = id.split(':')
        const state = REVIEW_STATES.find(name => id === `state:${name}`)
        if (state !== undefined) {
          props.onToggleState(state)
          return
        }
        open.value = false
        const chosen = REVIEW_ORDERS.find(name => id === `order:${name}`)
        if (chosen !== undefined) props.onOrder(chosen)
        else if (kind === 'view') props.onView(value === 'compact' ? 'compact' : 'detailed')
        else if (kind === 'author') props.onAuthor(writers[Number(value || NaN)] ?? null)
        else if (kind === 'requests') {
          if ((value === 'direct') !== props.directOnly) props.onToggleDirect()
        } else {
          props.onScope(choices[Number(value || NaN)] ?? null)
        }
      }
      return h(Menu, {
        open: open.value,
        onClose: close,
        portal: true,
        dense: true,
        align: 'end',
        submenuBackLabel: props.t('reviewPage.filter.back'),
        anchor: h(Tooltip, { label: props.t('reviewPage.filter'), side: 'bottom' }, {
          default: () =>
            h('button', {
              type: 'button',
              class: clsx(css.iconButton, active && css.iconButtonActive),
              'aria-label': props.t('reviewPage.filter'),
              'aria-haspopup': 'menu',
              'aria-expanded': open.value,
              onClick: () => { open.value = !open.value },
            }, [h(IconSlidersTwoOutlineRegular, { size: 16 })]),
        }),
        items,
        selectedIds: [`view:${props.view}`, ...props.states.map(name => `state:${name}`), props.directOnly ? 'requests:direct' : 'requests:all'],
        onSelect: select,
      })
    }
  },
})

interface ItemProps {
  readonly item: ReviewItem
  readonly filter: ForgeViewerFilter
  readonly selected: boolean
  readonly qualified: boolean
  readonly hosted: boolean
  readonly order: ForgeViewerOrder
  readonly now: number
  readonly onSelect: (url: string) => void
  readonly t: Translate
}

function CompactDetails(props: Pick<ItemProps, 'item' | 'filter' | 'qualified' | 'hosted' | 'order' | 'now' | 't'>) {
  const { item, filter, qualified, hosted, order, now, t } = props
  const { summary } = item
  const { repository, number } = summary.ref
  const hint = reviewHint(summary, filter)
  const ago = formatAgo(summaryTime(summary, order), now, t)
  return h('span', { class: css.compactCard }, [
    h('span', { class: css.compactCardTitle }, summary.title),
    h('span', { class: css.cardMeta }, [
      hosted ? h(Fragment, null, [h('span', null, item.host), h('span', { 'aria-hidden': 'true' }, '·')]) : null,
      h('span', null, qualified ? `${repository.owner}/${repository.name}#${number}` : t('change.number', { number })),
      summary.author !== null
        ? h(Fragment, null, [h('span', { 'aria-hidden': 'true' }, '·'), h('span', { class: css.ellipsis }, summary.author.login)])
        : null,
      ago !== undefined ? h(Fragment, null, [h('span', { 'aria-hidden': 'true' }, '·'), h('span', null, ago)]) : null,
    ]),
    hint !== undefined ? h('span', { class: css.itemHint, 'data-tone': hint.tone }, t(hint.key, hint.params)) : null,
  ])
}

const CompactItem = defineComponent({
  name: 'ReviewListCompactItem',
  props: {
    item: { type: Object as PropType<ReviewItem>, required: true },
    filter: { type: String as PropType<ForgeViewerFilter>, required: true },
    selected: { type: Boolean, required: true },
    qualified: { type: Boolean, required: true },
    hosted: { type: Boolean, required: true },
    order: { type: String as PropType<ForgeViewerOrder>, required: true },
    now: { type: Number, required: true },
    onSelect: { type: Function as PropType<(url: string) => void>, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    const title = ref<HTMLSpanElement | null>(null)
    const marquee = useHoverMarquee(title)

    return () => {
      const { summary } = props.item
      const checks = summaryChecks(summary)
      const time = formatShortAgo(summaryTime(summary, props.order), props.now, props.t)
      return h('li', null, [
        h(
          HoverCard,
          {
            grouped: true,
            openDelayMs: 800,
            copyText: summary.title,
            copyLabel: props.t('reviewPage.copyTitle'),
            copiedLabel: props.t('toast.copied'),
          },
          {
            content: () =>
              CompactDetails({
                item: props.item,
                filter: props.filter,
                qualified: props.qualified,
                hosted: props.hosted,
                order: props.order,
                now: props.now,
                t: props.t,
              }),
            anchor: () =>
              h(
                'button',
                {
                  type: 'button',
                  class: css.compactItem,
                  'aria-current': props.selected ? 'true' : undefined,
                  'data-forge-review-item': summary.url,
                  onPointerenter: marquee.onPointerEnter,
                  onPointerleave: marquee.onPointerLeave,
                  onClick: () => { props.onSelect(summary.url) },
                },
                [
                  h('span', { class: css.compactGlyph }, [h(ChangeRequestGlyph, { tone: summaryTone(summary), checks, size: 16 })]),
                  h(MarqueeText, { ref: title, className: css.compactTitle ?? '' }, { default: () => summary.title }),
                  time !== undefined ? h('span', { class: css.compactTime }, time) : null,
                ],
              ),
          },
        ),
      ])
    }
  },
})

function Item({ item, filter, selected, qualified, order, now, onSelect, t }: ItemProps) {
  const { summary } = item
  const { repository, number } = summary.ref
  const hint = reviewHint(summary, filter)
  const time = formatShortAgo(summaryTime(summary, order), now, t)
  const checks = summaryChecks(summary)
  return h('li', { key: summary.url }, [
    h(
      'button',
      {
        type: 'button',
        class: css.item,
        'aria-current': selected ? 'true' : undefined,
        'data-forge-review-item': summary.url,
        onClick: () => { onSelect(summary.url) },
      },
      [
        h('span', { class: css.itemGlyph }, [h(ChangeRequestGlyph, { tone: summaryTone(summary), checks, size: 16 })]),
        h('span', { class: css.itemText }, [
          h('span', { class: css.itemTitle }, summary.title),
          h('span', { class: css.itemMeta }, [
            h('span', { class: css.itemFacts }, [
              h('span', { class: css.itemLine }, [
                h('span', { class: css.itemName }, [
                  qualified ? h('span', { class: css.itemRepository }, repository.name) : null,
                  h('span', { class: css.itemNumber }, t('change.number', { number })),
                ]),
                summary.author !== null
                  ? h(Fragment, null, [h('span', { 'aria-hidden': 'true' }, '·'), h('span', { class: css.itemAuthor }, summary.author.login)])
                  : null,
              ]),
              hint !== undefined ? h('span', { class: css.itemHint, 'data-tone': hint.tone }, t(hint.key, hint.params)) : null,
            ]),
            time !== undefined ? h('span', { class: css.itemTime }, time) : null,
          ]),
        ]),
      ],
    ),
  ])
}

function failureText({ forge, host, failure }: ReviewHostFailure, t: Translate): string {
  if (failure.code === 'unauthenticated') return t('reviewPage.signIn', { host })
  const failed = (message: string): string => t('reviewPage.listFailed', { host, message })
  if (failure.code === 'tool-missing') return toolMissingText(t, forge, failed(failure.message))
  if (failure.code === 'rate-limited') return failed(t('change.failure.rateLimited'))
  return failed(failure.message)
}

function HostFailures({ failures, copyText, onOpenSettings, t }: {
  readonly failures: readonly ReviewHostFailure[]
  readonly copyText: (text: string) => void
  readonly onOpenSettings: (() => void) | undefined
  readonly t: Translate
}) {
  if (failures.length === 0) return null
  return h(
    'div',
    { class: css.notices },
    failures.map((entry) => {
      const { forge, host, failure, signIn } = entry
      const command = failure.code === 'unauthenticated' ? signIn : null
      return h('div', { key: `${forge} ${host}`, class: css.notice, role: 'status', 'data-forge-review-failure': host }, [
        h('span', null, failureText(entry, t)),
        command !== null ? h('span', { class: css.noticeCommand }, [h('code', null, command)]) : null,
        command !== null || onOpenSettings !== undefined
          ? h('span', { class: css.noticeActions }, [
            command !== null ? CopyCommandButton({ command, copyText, label: t('signin.copy') }) : null,
            onOpenSettings !== undefined
              ? h(Button, { size: 'sm', variant: 'outline', onClick: onOpenSettings }, { default: () => t('reviewPage.hostSettings') })
              : null,
          ])
          : null,
      ])
    }),
  )
}

const SKELETON_ROWS = [
  { title: 94, wrapped: 46, meta: 38 },
  { title: 82, wrapped: 0, meta: 45 },
  { title: 97, wrapped: 63, meta: 33 },
  { title: 71, wrapped: 0, meta: 41 },
  { title: 90, wrapped: 35, meta: 48 },
  { title: 86, wrapped: 57, meta: 36 },
] as const

function SkeletonItems({ view, count }: { readonly view: ReviewView; readonly count: number }) {
  return h(
    'div',
    { 'aria-hidden': 'true', 'data-forge-review-skeleton': view },
    SKELETON_ROWS.slice(0, count).map((row, index) =>
      view === 'compact'
        ? h('div', { key: index, class: css.skeletonCompact }, [
          h('span', { class: clsx(loading.fill, css.skeletonGlyph) }),
          h('span', { class: css.skeletonText }, [
            h('span', { class: clsx(loading.fill, css.skeletonBar), style: { width: `${row.title}%` } }),
          ]),
          h('span', { class: clsx(loading.fill, css.skeletonTime) }),
        ])
        : h('div', { key: index, class: css.skeletonItem }, [
          h('span', { class: clsx(loading.fill, css.skeletonGlyph) }),
          h('span', { class: css.skeletonText }, [
            h('span', { class: clsx(loading.fill, css.skeletonBar), style: { width: `${row.title}%` } }),
            row.wrapped > 0 ? h('span', { class: clsx(loading.fill, css.skeletonBar), style: { width: `${row.wrapped}%` } }) : null,
            h('span', { class: clsx(loading.fill, css.skeletonBar, css.skeletonMeta), style: { width: `${row.meta}%` } }),
          ]),
        ]),
    ),
  )
}

/**
 * Render the list column.
 */
export const ReviewList = defineComponent({
  name: 'ReviewList',
  props: {
    frame: { type: Object as PropType<ForgeReviewFrame | undefined>, default: undefined },
    stopped: { type: Object as PropType<ReviewListProps['stopped']>, default: null },
    selected: { type: String as PropType<string | null>, default: null },
    query: { type: String, required: true },
    scope: { type: Object as PropType<ReviewScope | null>, default: null },
    directOnly: { type: Boolean, required: true },
    states: { type: Array as PropType<readonly ChangeRequestState[]>, required: true },
    order: { type: String as PropType<ForgeViewerOrder>, required: true },
    author: { type: String as PropType<string | null>, default: null },
    authors: { type: Array as PropType<readonly string[]>, required: true },
    onToggleState: { type: Function as PropType<ReviewListProps['onToggleState']>, required: true },
    onOrder: { type: Function as PropType<ReviewListProps['onOrder']>, required: true },
    onAuthor: { type: Function as PropType<ReviewListProps['onAuthor']>, required: true },
    folded: { type: Object as PropType<ReviewListProps['folded']>, required: true },
    refreshing: { type: Boolean, required: true },
    now: { type: Number, required: true },
    onSelect: { type: Function as PropType<ReviewListProps['onSelect']>, required: true },
    onSearch: { type: Function as PropType<ReviewListProps['onSearch']>, required: true },
    repositories: { type: Array as PropType<readonly ReviewRepository[]>, required: true },
    onScope: { type: Function as PropType<ReviewListProps['onScope']>, required: true },
    onToggleDirect: { type: Function as PropType<ReviewListProps['onToggleDirect']>, required: true },
    view: { type: String as PropType<ReviewView>, required: true },
    onView: { type: Function as PropType<ReviewListProps['onView']>, required: true },
    onFold: { type: Function as PropType<ReviewListProps['onFold']>, required: true },
    onRefresh: { type: Function as PropType<ReviewListProps['onRefresh']>, required: true },
    onRetry: { type: Function as PropType<ReviewListProps['onRetry']>, required: true },
    copyText: { type: Function as PropType<ReviewListProps['copyText']>, required: true },
    onOpenSettings: { type: Function as PropType<ReviewListProps['onOpenSettings']>, default: undefined },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    const sections = computed(() =>
      reviewSections(props.frame, props.directOnly, props.scope?.host ?? null, props.order).map(section => ({
        section,
        index: new TextSearchIndex(section.items ?? [], reviewSearchKeys),
      })),
    )
    const failures = computed(() => reviewFailures(props.frame, props.scope?.host ?? null))

    const openUrl = (url: string): void => {
      props.onSelect(url)
      props.onSearch('')
    }

    return () => {
      const host = props.scope?.host ?? null
      const pasted = pastedUrl(props.query)
      const named = reviewRepositories(props.frame).filter(item => host === null || item.host === host)
      const qualified = named.length > 1
      const hosted = new Set(named.map(item => item.host)).size > 1

      let body: VNodeChild
      if (props.stopped !== null && props.frame === undefined) {
        body = h('div', { class: css.centered, role: 'status' }, [
          h('span', null, props.t('reviewPage.streamFailed')),
          h(Button, { size: 'sm', variant: 'outline', onClick: props.onRetry }, { default: () => props.t('retry') }),
        ])
      } else if (props.frame === undefined) {
        body = h('div', { 'aria-busy': 'true', 'aria-label': props.t('reviewPage.loading') }, [
          h('div', { class: css.skeletonHeader, 'aria-hidden': 'true' }, [h('span', { class: clsx(loading.fill, css.skeletonHeading) })]),
          SkeletonItems({ view: props.view, count: SKELETON_ROWS.length }),
        ])
      } else if (sections.value.length === 0) {
        body = h('div', { class: css.empty }, [
          h('p', { class: css.emptyTitle }, props.t('reviewPage.noHosts')),
          h('p', { class: css.emptyHint }, props.t('reviewPage.noHostsHint')),
        ])
      } else {
        const frame = props.frame
        const awaits = (section: ReviewSection): boolean => section.pending && frame.reading
        const unread = failures.value.length > 0 && sections.value.every(({ section }) => section.items === null && !awaits(section))
        body = h(Fragment, null, [
          ...(!unread
            ? sections.value.map(({ section, index }) => {
              const title = props.t(SECTION[section.filter])
              const open = props.folded[section.filter] !== true
              const shown = index.search(props.query)
              const awaited = awaits(section)
              let rows: VNodeChild = null
              if (open && shown.length > 0) {
                rows = h(
                  'ul',
                  { class: css.items, 'data-view': props.view },
                  shown.map(item =>
                    props.view === 'compact'
                      ? h(CompactItem, {
                        key: item.summary.url,
                        item,
                        filter: section.filter,
                        selected: item.summary.url === props.selected,
                        qualified,
                        hosted,
                        order: props.order,
                        now: props.now,
                        onSelect: props.onSelect,
                        t: props.t,
                      })
                      : Item({
                        item,
                        filter: section.filter,
                        selected: item.summary.url === props.selected,
                        qualified,
                        hosted,
                        order: props.order,
                        now: props.now,
                        onSelect: props.onSelect,
                        t: props.t,
                      }),
                  ),
                )
              } else if (open && section.items !== null && !awaited) {
                rows = h('p', { class: css.sectionEmpty }, props.t(props.query.trim() === '' ? 'reviewPage.empty.section' : 'reviewPage.empty.search'))
              }
              return h('section', { key: section.filter, class: css.section, 'data-forge-review-section': section.filter }, [
                h('button', {
                  type: 'button',
                  class: css.sectionHeader,
                  'aria-expanded': open,
                  onClick: () => { props.onFold(section.filter) },
                }, [
                  h(IconChevronDownOutlineRegular, { size: 12, className: clsx(css.chevron, !open && css.chevronClosed) }),
                  h('span', { class: css.sectionTitle }, title),
                  section.items !== null && !awaited ? h('span', { class: css.sectionCount }, section.total.toLocaleString()) : null,
                ]),
                open
                  ? h(Fragment, null, [
                    rows,
                    awaited ? h('div', { 'aria-busy': 'true' }, [SkeletonItems({ view: props.view, count: shown.length > 0 ? 1 : 3 })]) : null,
                    section.truncated && props.query.trim() === ''
                      ? h('p', { class: css.sectionMore }, props.t('reviewPage.truncated', { count: section.total - shown.length }))
                      : null,
                  ])
                  : null,
              ])
            })
            : []),
          HostFailures({ failures: failures.value, copyText: props.copyText, onOpenSettings: props.onOpenSettings, t: props.t }),
        ])
      }

      return h('div', { class: css.list, 'data-forge-review-list': '' }, [
        h('div', { class: css.listHeader }, [
          h('h2', { class: css.listTitle }, props.t('reviewPage.title')),
          h(Tooltip, { label: props.t('reviewPage.refresh'), side: 'bottom' }, {
            default: () =>
              h('button', {
                type: 'button',
                class: css.iconButton,
                'aria-label': props.t('reviewPage.refresh'),
                'aria-disabled': props.refreshing,
                onClick: props.onRefresh,
              }, [h(RefreshGlyph, { busy: props.refreshing || props.frame?.reading === true, size: 16 })]),
          }),
          h(FilterMenu, {
            frame: props.frame,
            scope: props.scope,
            repositories: props.repositories,
            directOnly: props.directOnly,
            view: props.view,
            states: props.states,
            order: props.order,
            author: props.author,
            authors: props.authors,
            onScope: props.onScope,
            onToggleDirect: props.onToggleDirect,
            onView: props.onView,
            onToggleState: props.onToggleState,
            onOrder: props.onOrder,
            onAuthor: props.onAuthor,
            t: props.t,
          }),
        ]),
        h('div', { class: css.search }, [
          h(Input, {
            value: props.query,
            placeholder: props.t('reviewPage.search'),
            'aria-label': props.t('reviewPage.search'),
            onInput: (event: Event) => { props.onSearch((event.target as HTMLInputElement).value) },
            onKeydown: (event: KeyboardEvent) => {
              if (event.key === 'Enter' && pasted !== undefined) openUrl(pasted)
              if (event.key === 'Escape' && props.query !== '') props.onSearch('')
            },
          }, { icon: () => h(IconSearchOutlineRegular, { size: 16 }) }),
        ]),
        h('div', { class: css.listBody }, [
          pasted !== undefined
            ? h('button', { type: 'button', class: css.openUrl, onClick: () => { openUrl(pasted) } }, props.t('reviewPage.openUrl', { url: pasted }))
            : null,
          body,
        ]),
      ])
    }
  },
})
