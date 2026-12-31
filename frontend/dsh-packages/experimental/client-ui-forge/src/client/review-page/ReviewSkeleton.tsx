/**
 * Skeletons of the review page's detail, drawn while a change request, its description, or its activity is read.
 */
import { Fragment, h } from 'vue'
import clsx from 'clsx'
import loading from '../ChangesLoading.module.css'
import css from './ReviewPage.module.css'

const DESCRIPTION_LINES = [96, 100, 88, 54, 0, 92, 70, 38] as const

const STATUS_BLOCKS: readonly { readonly head: boolean; readonly rows: readonly number[] }[] = [
  { head: false, rows: [58] },
  { head: true, rows: [46, 62, 40] },
  { head: true, rows: [34, 30] },
  { head: false, rows: [28] },
]

function Fill({ className, width }: { readonly className?: string | undefined; readonly width?: string | undefined }) {
  return h('span', { class: clsx(loading.fill, className), style: width === undefined ? undefined : { width } })
}

function Lines({ widths }: { readonly widths: readonly number[] }) {
  return h(
    'div',
    { class: css.skeletonLines },
    widths.map((width, index) => (width === 0 ? h('i', { key: index }) : h('span', { key: index, class: loading.fill, style: { width: `${width}%` } }))),
  )
}

function Row({ width, timed = false, key }: { readonly width: number; readonly timed?: boolean; readonly key?: number }) {
  return h('div', { ...(key === undefined ? {} : { key }), class: css.skeletonRow }, [
    Fill({ className: css.skeletonGlyph ?? '' }),
    Fill({ className: css.skeletonBar ?? '', width: `${width}%` }),
    timed ? Fill({ className: css.skeletonTime ?? '' }) : null,
  ])
}

export function HeaderSkeleton() {
  return h(Fragment, null, [
    h('div', { class: css.skeletonTitle, 'aria-hidden': 'true' }, [Fill({})]),
    h('div', { class: css.skeletonDetailMeta, 'aria-hidden': 'true' }, [Fill({})]),
    h('div', { class: css.tabs, 'aria-hidden': 'true' }, [
      [0, 1, 2].map(tab => h('span', { key: tab, class: css.skeletonTab }, [Fill({})])),
    ]),
  ])
}

export function DescriptionSkeleton() {
  return h('div', { 'aria-hidden': 'true', 'data-forge-review-skeleton': 'description' }, [Lines({ widths: DESCRIPTION_LINES })])
}

export function ActivitySkeleton() {
  return h('div', { class: css.activityLines, 'aria-hidden': 'true', 'data-forge-review-skeleton': 'activity' }, [
    Row({ width: 34, timed: true }),
    Row({ width: 52, timed: true }),
    h('div', { class: css.activityComment }, [
      h('div', { class: css.activityCommentHead }, [
        Fill({ className: css.skeletonAvatar }),
        Fill({ className: css.skeletonBar, width: '96px' }),
      ]),
      Lines({ widths: [94, 60] }),
    ]),
    Row({ width: 40, timed: true }),
  ])
}

export function StatusSkeleton() {
  return h(
    'aside',
    { class: css.facts, 'aria-hidden': 'true', 'data-forge-review-skeleton': 'status' },
    STATUS_BLOCKS.map((block, index) =>
      h('div', { key: index, class: css.statusSection }, [
        block.head
          ? h('div', { class: css.statusHead }, [
            Fill({ className: css.skeletonBar, width: '36px' }),
            Fill({ className: css.skeletonSummary }),
          ])
          : null,
        h('div', { class: clsx(css.statusList, !block.head && css.skeletonHeadless) }, block.rows.map((width, row) => Row({ key: row, width }))),
      ]),
    ),
  )
}
