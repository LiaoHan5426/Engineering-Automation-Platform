/**
 * The status blocks of a change request.
 */
import { defineComponent, Fragment, h, ref } from 'vue'
import type { PropType, VNodeChild } from 'vue'
import clsx from 'clsx'
import {
  IconChevronDownOutlineRegular, IconChevronUpOutlineRegular, IconPlusOutlineRegular, IconRefreshOutlineRegular, Menu,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ChangeRequestCheck, ChangeRequestReviewer, ChangeRequestSnapshot } from '@deepseek-ai/dsh-experimental-forge/types'
import {
  ChangesRow, FinishedRow, MergeStateRow, reviewOutcome, type ChangeRequestActions,
} from '../ChangeRequestCard.tsx'
import {
  checkGroups, ChecksReadStatus, checksValue, checkTime, IssuesRow, rerunOf, ReviewerLine, ReviewerSearch, reviewersToAskAgain,
  ReviewRequestItems, useBusy, useCompleteChecks,
} from '../ChangeRequestOverview.tsx'
import { CheckGlyph } from '../glyphs.tsx'
import type { NS } from '../locales.ts'
import { checkCounts, type ChangeRequestEntry } from '../status.ts'
import overview from '../ChangeRequestOverview.module.css'
import forge from '../Forge.module.css'
import css from './ReviewPage.module.css'

type Translate = PropsLocale<typeof NS>['t']

const LISTED = 5

function Fold({ expanded, total, onToggle, t }: {
  readonly expanded: boolean
  readonly total: number
  readonly onToggle: () => void
  readonly t: Translate
}) {
  return h('button', {
    type: 'button',
    class: clsx(css.statusLine, css.statusLineButton, css.statusFold),
    'aria-expanded': expanded,
    onClick: onToggle,
  }, [
    h('span', { class: css.statusIcon, 'data-forge-review-fold': expanded ? 'less' : 'more' }, [
      expanded ? h(IconChevronUpOutlineRegular, { size: 12 }) : h(IconChevronDownOutlineRegular, { size: 12 }),
    ]),
    expanded ? t('fold.less') : t('reviewPage.showAll', { count: total }),
  ])
}

function CheckLine({ check, openLink, t, key }: {
  readonly check: ChangeRequestCheck
  readonly openLink: (url: string) => void
  readonly t: Translate
  readonly key: number
}) {
  const parts = [
    h('span', { class: css.statusIcon }, [h(CheckGlyph, { state: check.state, size: 14 })]),
    h('span', { class: forge.ellipsis }, check.name),
    h('span', { class: overview.checkTime }, checkTime(check, t)),
  ]
  const link = check.url
  if (link === null) return h('div', { key, class: css.statusLine, 'data-forge-check-item': check.state }, parts)
  return h('button', {
    key,
    type: 'button',
    class: clsx(css.statusLine, css.statusLineButton),
    'data-forge-check-item': check.state,
    onClick: () => { openLink(link) },
  }, parts)
}

export type StatusActions = Pick<ChangeRequestActions,
  'openLink' | 'readChecks' | 'rerunChecks' | 'requestReviews' | 'reviewerCandidates' | 'updateBranch' | 'viewChanges'>

export interface StatusProps {
  readonly frame: ChangeRequestEntry
  readonly snapshot: ChangeRequestSnapshot
  readonly actions: StatusActions
  readonly t: Translate
}

const Checks = defineComponent({
  name: 'ReviewStatusChecks',
  props: {
    frame: { type: Object as PropType<ChangeRequestEntry>, required: true },
    snapshot: { type: Object as PropType<ChangeRequestSnapshot>, required: true },
    actions: { type: Object as PropType<StatusActions>, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    const all = ref(false)
    const [busy, run] = useBusy()
    const { displayed, read, retry } = useCompleteChecks(() => props.snapshot, true, () => props.actions.readChecks)

    return () => {
      const disp = displayed.value
      const label = props.t('change.row.checks')
      const none = disp.checks.length === 0 && !disp.checksTruncated
      const attention = checkGroups(disp.checks, 'attention')
      const listed = attention.flatMap(group => group.checks).slice(0, LISTED)
      const rerun = rerunOf(disp, props.actions.rerunChecks)
      const failed = !disp.checksTruncated && checkCounts(disp.checks).failed > 0
      const lines = (checks: readonly ChangeRequestCheck[]): VNodeChild =>
        checks.map((check, index) => CheckLine({ key: index, check, openLink: props.actions.openLink, t: props.t }))

      return h('section', { class: css.statusSection, 'aria-label': label, 'data-forge-review-checks': '' }, [
        h('h3', { class: css.statusHead }, [
          h('span', null, label),
          h('span', { class: css.statusSummary, 'data-tone': failed ? 'error' : undefined }, none ? props.t('change.ci.none') : checksValue(disp, props.t)),
        ]),
        !none
          ? h('div', { class: css.statusList }, [
            all.value
              ? [...attention, ...checkGroups(disp.checks, 'quiet')].map(group =>
                h('div', { key: group.group, role: 'group', 'aria-label': props.t(group.label), 'data-forge-check-group': group.group }, [
                  h('div', { class: overview.menuLabel, role: 'presentation' }, `${props.t(group.label)} · ${group.checks.length}`),
                  lines(group.checks),
                ]),
              )
              : lines(listed),
            h(ChecksReadStatus, { read: read.value, retry, t: props.t }),
            disp.checks.length > listed.length
              ? Fold({ expanded: all.value, total: disp.checks.length, onToggle: () => { all.value = !all.value }, t: props.t })
              : null,
            rerun !== undefined
              ? h('button', {
                type: 'button',
                class: clsx(css.statusLine, css.statusLineButton, css.statusAction),
                disabled: busy.value,
                'data-forge-review-rerun': '',
                onClick: () => { run(() => rerun(props.frame, { headSha: props.snapshot.headSha })) },
              }, [
                h('span', { class: css.statusIcon }, [h(IconRefreshOutlineRegular, { size: 14 })]),
                props.t('checks.rerunFailed'),
              ])
              : null,
          ])
          : null,
      ])
    }
  },
})

function renderRequestReviewRows({ url, list, again, searching, coarsePointer, ask, frame, close, run, onSearch, t }: {
  readonly url: string
  readonly list: NonNullable<ChangeRequestActions['reviewerCandidates']>
  readonly again: readonly ChangeRequestReviewer[]
  readonly searching: boolean
  readonly coarsePointer: boolean
  readonly ask: NonNullable<ChangeRequestActions['requestReviews']>
  readonly frame: ChangeRequestEntry
  readonly close: () => void
  readonly run: (action: () => Promise<void>) => void
  readonly onSearch: () => void
  readonly t: Translate
}) {
  const choose = (login: string): void => {
    close()
    run(() => ask(frame, [{ kind: 'user', login }]))
  }
  const request = (reviewer: Pick<ChangeRequestReviewer, 'kind' | 'login'>): void => {
    close()
    run(() => ask(frame, [reviewer]))
  }
  return searching || again.length === 0
    ? h(ReviewerSearch, { url, list, coarsePointer, t, choose })
    : h(ReviewRequestItems, { again, separated: false, onSearch, t, onRequest: request })
}

const Reviewers = defineComponent({
  name: 'ReviewStatusReviewers',
  props: {
    frame: { type: Object as PropType<ChangeRequestEntry>, required: true },
    snapshot: { type: Object as PropType<ChangeRequestSnapshot>, required: true },
    actions: { type: Object as PropType<StatusActions>, required: true },
    coarsePointer: { type: Boolean, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    const all = ref(false)
    const open = ref(false)
    const searching = ref(false)
    const [busy, run] = useBusy()

    const close = (): void => {
      open.value = false
      searching.value = false
    }

    return () => {
      const { reviewers } = props.snapshot
      const label = props.t('change.row.review')
      const ongoing = props.snapshot.state === 'open'
      const outcome = reviewOutcome(props.snapshot, props.t)
      const { requestReviews, reviewerCandidates } = props.actions
      const requesting = ongoing && props.snapshot.canRequestReviews && requestReviews !== undefined && reviewerCandidates !== undefined
        ? { ask: requestReviews, list: reviewerCandidates }
        : undefined
      const again = reviewersToAskAgain(reviewers)
      const lined = reviewers.length > 0 || props.snapshot.reviewersTruncated || requesting !== undefined

      return h('section', { class: css.statusSection, 'aria-label': label, 'data-forge-review-reviewers': '' }, [
        h('h3', { class: css.statusHead }, [
          h('span', null, label),
          ongoing ? h('span', { class: css.statusSummary, 'data-tone': outcome.tone }, outcome.value) : null,
        ]),
        lined
          ? h('div', { class: css.statusList }, [
            ...(all.value ? reviewers : reviewers.slice(0, LISTED)).map(reviewer =>
              h(ReviewerLine, { key: `${reviewer.kind}:${reviewer.login}`, reviewer, headSha: props.snapshot.headSha, t: props.t }),
            ),
            reviewers.length > LISTED
              ? Fold({ expanded: all.value, total: reviewers.length, onToggle: () => { all.value = !all.value }, t: props.t })
              : null,
            props.snapshot.reviewersTruncated
              ? h('button', {
                type: 'button',
                class: clsx(css.statusLine, css.statusLineButton, css.statusFold),
                onClick: () => { props.actions.openLink(props.snapshot.url) },
              }, props.t('reviewers.truncated'))
              : null,
            requesting !== undefined
              ? h(Menu, {
                open: open.value,
                onClose: close,
                portal: true,
                dense: true,
                align: 'start',
                className: css.statusAnchor ?? '',
                listClassName: overview.menu ?? '',
                anchor: h('button', {
                  type: 'button',
                  class: clsx(css.statusLine, css.statusLineButton, css.statusAction),
                  'aria-haspopup': 'menu',
                  'aria-expanded': open.value,
                  disabled: busy.value,
                  'data-forge-review-request': '',
                  onClick: () => { if (open.value) close(); else open.value = true },
                }, [
                  h('span', { class: css.statusIcon }, [h(IconPlusOutlineRegular, { size: 14 })]),
                  props.t('reviewPage.requestReview'),
                ]),
              }, {
                default: () =>
                  renderRequestReviewRows({
                    url: props.snapshot.url,
                    list: requesting.list,
                    again,
                    searching: searching.value,
                    coarsePointer: props.coarsePointer,
                    ask: requesting.ask,
                    frame: props.frame,
                    close,
                    run,
                    onSearch: () => { searching.value = true },
                    t: props.t,
                  }),
              })
              : null,
          ])
          : null,
      ])
    }
  },
})

/**
 * Render the status blocks.
 */
export function ReviewStatus({ frame, snapshot, name, now, actions, locale, coarsePointer, threads = true, t }: StatusProps & {
  readonly name: string
  readonly now: number
  readonly locale: string
  readonly coarsePointer: boolean
  readonly threads?: boolean | undefined
}) {
  const changes = threads && (snapshot.unresolvedThreads > 0 || snapshot.threadsTruncated)
    ? h(ChangesRow, { entry: frame, snapshot, name, actions, locale, lines: false, t })
    : null
  if (snapshot.state !== 'open') {
    return h(Fragment, null, [
      h('div', { class: css.statusCard, 'data-forge-review-finished': '' }, [
        h('div', { class: css.statusRows }, [
          h(FinishedRow, { snapshot, now, t }),
          changes,
        ]),
      ]),
      snapshot.reviewers.length > 0
        ? h(Reviewers, { frame, snapshot, actions, coarsePointer, t })
        : null,
    ])
  }
  return h(Fragment, null, [
    h('div', { class: css.statusCard, 'data-tone': snapshot.mergeability === 'conflicting' ? 'error' : undefined, 'data-forge-review-merge': '' }, [
      h('div', { class: css.statusRows }, [
        h(MergeStateRow, { entry: frame, snapshot, updateBranch: actions.updateBranch, t }),
      ]),
    ]),
    h(Checks, { key: `checks:${snapshot.headSha}`, frame, snapshot, actions, t }),
    h(Reviewers, { key: `reviewers:${snapshot.headSha}`, frame, snapshot, actions, coarsePointer, t }),
    changes !== null || snapshot.closingIssues.length > 0
      ? h('div', { class: css.statusCard, 'data-forge-review-changes': '' }, [
        h('div', { class: css.statusRows }, [
          changes,
          h(IssuesRow, { snapshot, openLink: actions.openLink, t }),
        ]),
      ])
      : null,
  ])
}
