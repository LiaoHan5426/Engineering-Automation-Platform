/**
 * The summary tab's activity of one change request: comments, submitted reviews, commits, state changes, and composer.
 */
import { computed, defineComponent, Fragment, h, nextTick, ref, watch } from 'vue'
import type { PropType, VNodeChild } from 'vue'
import clsx from 'clsx'
import {
  Button, IconBranchOutlineRegular, IconCheckCircleOutlineRegular, IconChevronDownOutlineRegular, IconClockOutlineRegular,
  IconCloseCircleFillRegular, IconEditOutlineRegular, IconEyeOutlineRegular, IconUserOutlineRegular, MarkdownText, ShortcutKeys,
  type MarkdownLabels,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ChangeRequestActivity, ForgeCommentAuthor, ReviewVerdict } from '@deepseek-ai/dsh-experimental-forge/types'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import { assertNever } from '@deepseek-ai/dsh-util-values'
import { openOnLabel } from '../forge-copy.ts'
import { formatAgo } from '../format.ts'
import { ChangeRequestGlyph } from '../glyphs.tsx'
import type { NS } from '../locales.ts'
import { Avatar } from '../ReviewThreads.tsx'
import { activityEntries, longBody, type ActivityCommit, type ActivityEvent } from './review-activity.ts'
import { descriptionMarkdown } from './review-lists.ts'
import { ActivitySkeleton } from './ReviewSkeleton.tsx'
import css from './ReviewPage.module.css'

type Translate = PropsLocale<typeof NS>['t']

const ACTOR = '\u0000'
const SHORT_SHA = 7

export interface ReviewActivityProps {
  readonly url: string
  readonly revision: string
  readonly forge: string | null
  readonly read: (url: string, signal: AbortSignal) => Promise<RemoteResult<ChangeRequestActivity | null>>
  readonly comment: (url: string, body: string) => Promise<RemoteResult<void>>
  readonly onOpenChanges: () => void
  readonly onOpenCommit: (sha: string) => void
  readonly openLink: (url: string) => void
  readonly now: number
  readonly markdown: MarkdownLabels
  readonly t: Translate
}

interface ActivityRead {
  readonly url: string
  readonly activity: ChangeRequestActivity | null | undefined
  readonly failure: string | null
}

function useActivity(
  url: () => string,
  revision: () => string,
  read: () => ReviewActivityProps['read'],
) {
  const attempt = ref(0)
  const state = ref<ActivityRead | null>(null)

  watch(
    [url, revision, attempt, read],
    ([currentUrl, _rev, _att, currentRead], _prev, onCleanup) => {
      const controller = new AbortController()
      void currentRead(currentUrl, controller.signal).then((result) => {
        if (controller.signal.aborted) return
        const prev = state.value
        state.value = result.ok
          ? { url: currentUrl, activity: result.value, failure: null }
          : {
            url: currentUrl,
            activity: prev?.url === currentUrl ? prev.activity : undefined,
            failure: result.error.message,
          }
      })
      onCleanup(() => { controller.abort() })
    },
    { immediate: true },
  )

  const current = computed(() => (state.value?.url === url() ? state.value : null))
  return {
    activity: computed(() => current.value?.activity),
    failure: computed(() => current.value?.failure ?? null),
    reload: () => { attempt.value += 1 },
  }
}

function CommitGlyph() {
  return h(
    'svg',
    { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.25, 'stroke-linecap': 'round', 'aria-hidden': 'true' },
    [
      h('circle', { cx: 8, cy: 8, r: 2.75 }),
      h('path', { d: 'M1.5 8h3.75M10.75 8h3.75' }),
    ],
  )
}

function renderLine({ glyph, tone, text, at, end, nested = false, expanded, act, now, t }: {
  readonly glyph: VNodeChild
  readonly tone?: 'success' | 'error' | undefined
  readonly text: VNodeChild
  readonly at: string
  readonly end?: VNodeChild
  readonly nested?: boolean
  readonly expanded?: boolean | undefined
  readonly act?: { readonly label: string; readonly run: () => void } | undefined
  readonly now: number
  readonly t: Translate
}) {
  const content = [
    h('span', { class: css.activityGlyph, 'data-tone': tone }, [glyph]),
    h('span', { class: css.activityText }, [text]),
    h('span', { class: css.activityTime }, formatAgo(at, now, t)),
    end !== undefined ? h('span', { class: css.activityEnd }, [end]) : null,
  ]
  const className = clsx(css.activityLine, nested && css.activityNested)
  return act === undefined
    ? h('div', { class: className, 'data-forge-review-line': '' }, content)
    : h(
      'button',
      { type: 'button', class: className, 'data-forge-review-line': '', 'aria-label': act.label, 'aria-expanded': expanded, onClick: act.run },
      content,
    )
}

function sentence(text: string, actor: ForgeCommentAuthor | null, t: Translate) {
  const [before, ...after] = text.split(ACTOR)
  const name = actor?.login ?? t('thread.deletedAuthor')
  return h(Fragment, null, [
    before,
    h('b', { class: css.activityActor }, name),
    h('span', { class: css.activityRest }, after.join('')),
  ])
}

function renderCommitLine({ commit, nested, onOpen, now, t, key }: {
  readonly commit: ActivityCommit
  readonly nested: boolean
  readonly onOpen: ReviewActivityProps['onOpenCommit']
  readonly now: number
  readonly t: Translate
  readonly key?: string
}) {
  return h(
    Fragment,
    key === undefined ? null : { key },
    [
      renderLine({
        glyph: CommitGlyph(),
        text: nested ? commit.title : h('b', { class: css.activityActor }, commit.title),
        at: commit.at,
        nested,
        end: h('span', { class: css.activitySha }, commit.sha.slice(0, SHORT_SHA)),
        now,
        t,
        act: { label: `${commit.title}, ${t('reviewPage.activity.viewInChanges')}`, run: () => { onOpen(commit.sha) } },
      }),
    ],
  )
}

const Commits = defineComponent({
  name: 'ReviewActivityCommits',
  props: {
    commits: { type: Array as unknown as PropType<readonly [ActivityCommit, ...ActivityCommit[]]>, required: true },
    onOpen: { type: Function as PropType<ReviewActivityProps['onOpenCommit']>, required: true },
    now: { type: Number, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    const open = ref(false)

    return () => {
      const [first, ...later] = props.commits
      const last = later.at(-1)
      if (last === undefined) {
        return renderCommitLine({ commit: first, nested: false, onOpen: props.onOpen, now: props.now, t: props.t })
      }
      const count = props.t('reviewPage.activity.commits', { count: props.commits.length })
      return h(Fragment, null, [
        renderLine({
          glyph: CommitGlyph(),
          text: h('b', { class: css.activityActor }, count),
          at: last.at,
          expanded: open.value,
          act: { label: count, run: () => { open.value = !open.value } },
          now: props.now,
          t: props.t,
          end: h(IconChevronDownOutlineRegular, { size: 12, className: clsx(css.chevron, !open.value && css.chevronClosed) }),
        }),
        ...(open.value
          ? props.commits.map(commit =>
            renderCommitLine({ key: commit.sha, commit, nested: true, onOpen: props.onOpen, now: props.now, t: props.t }),
          )
          : []),
      ])
    }
  },
})

const CommentCard = defineComponent({
  name: 'ReviewActivityCommentCard',
  props: {
    actor: { type: Object as PropType<ForgeCommentAuthor | null>, default: null },
    at: { type: String, required: true },
    body: { type: String, required: true },
    now: { type: Number, required: true },
    markdown: { type: Object as PropType<MarkdownLabels>, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    const open = ref(false)
    const text = computed(() => descriptionMarkdown(props.body, {}))
    const long = computed(() => longBody(props.body))

    return () =>
      h('div', { class: css.activityComment, 'data-forge-review-comment': '' }, [
        h('div', { class: css.activityCommentHead }, [
          h(Avatar, { author: props.actor, size: 20 }),
          h('b', { class: css.activityActor }, props.actor?.login ?? props.t('thread.deletedAuthor')),
          props.actor?.bot === true ? h('span', { class: css.activityTag }, props.t('thread.bot')) : null,
          h('span', { class: css.activityTime }, formatAgo(props.at, props.now, props.t)),
        ]),
        h('div', { class: clsx(css.activityBody, long.value && !open.value && css.activityClamp) }, [
          h(MarkdownText, { text: text.value, labels: props.markdown, variant: 'compact', omitHtml: true }),
        ]),
        long.value
          ? h(
            'button',
            { type: 'button', class: css.activityMore, 'aria-expanded': open.value, onClick: () => { open.value = !open.value } },
            props.t(open.value ? 'thread.collapse' : 'thread.expand'),
          )
          : null,
      ])
  },
})

function verdictLine(verdict: ReviewVerdict, t: Translate) {
  const actor = { actor: ACTOR }
  switch (verdict) {
    case 'approved':
      return { glyph: h(IconCheckCircleOutlineRegular, { size: 16 }), tone: 'success' as const, text: t('reviewPage.activity.approved', actor) }
    case 'changes-requested':
      return { glyph: h(IconEditOutlineRegular, { size: 16 }), tone: 'error' as const, text: t('reviewPage.activity.changesRequested', actor) }
    case 'commented':
      return { glyph: h(IconEyeOutlineRegular, { size: 16 }), tone: undefined, text: t('reviewPage.activity.commented', actor) }
    case 'dismissed':
      return { glyph: h(IconCloseCircleFillRegular, { size: 16 }), tone: undefined, text: t('reviewPage.activity.dismissed', actor) }
    default:
      return assertNever(verdict, 'ReviewVerdict')
  }
}

function renderEvent({ item, onOpenChanges, now, markdown, t, key }: {
  readonly item: ActivityEvent
  readonly onOpenChanges: () => void
  readonly now: number
  readonly markdown: MarkdownLabels
  readonly t: Translate
  readonly key: string
}) {
  const line = (glyph: VNodeChild, text: string) =>
    h(Fragment, { key }, [renderLine({ glyph, text: sentence(text, item.actor, t), at: item.at, now, t })])
  switch (item.kind) {
    case 'comment':
      return h(CommentCard, { key, actor: item.actor, at: item.at, body: item.body, now, markdown, t })
    case 'review': {
      const { glyph, tone, text } = verdictLine(item.verdict, t)
      const inline = item.comments === 0
        ? undefined
        : { text: `${text} · ${t('reviewPage.activity.inline', { count: item.comments })}`, open: t('reviewPage.activity.viewInChanges') }
      const name = item.actor?.login ?? t('thread.deletedAuthor')
      return h(Fragment, { key }, [
        renderLine({
          glyph,
          tone,
          text: sentence(inline?.text ?? text, item.actor, t),
          at: item.at,
          now,
          t,
          end: inline?.open,
          act: inline === undefined ? undefined : { label: `${inline.text.replace(ACTOR, name)}, ${inline.open}`, run: onOpenChanges },
        }),
        item.body.trim() !== ''
          ? h(CommentCard, { actor: item.actor, at: item.at, body: item.body, now, markdown, t })
          : null,
      ])
    }
    case 'merged': return line(h(ChangeRequestGlyph, { tone: 'merged', size: 16 }), t('reviewPage.activity.merged', { actor: ACTOR }))
    case 'closed': return line(h(ChangeRequestGlyph, { tone: 'closed', size: 16 }), t('reviewPage.activity.closed', { actor: ACTOR }))
    case 'reopened': return line(h(ChangeRequestGlyph, { tone: 'open', size: 16 }), t('reviewPage.activity.reopened', { actor: ACTOR }))
    case 'ready-for-review': return line(h(IconEyeOutlineRegular, { size: 16 }), t('reviewPage.activity.readyForReview', { actor: ACTOR }))
    case 'converted-to-draft':
      return line(h(ChangeRequestGlyph, { tone: 'draft', tinted: false, size: 16 }), t('reviewPage.activity.convertedToDraft', { actor: ACTOR }))
    case 'force-pushed': return line(h(IconBranchOutlineRegular, { size: 16 }), t('reviewPage.activity.forcePushed', { actor: ACTOR }))
    case 'auto-merge-enabled':
      return line(h(IconCheckCircleOutlineRegular, { size: 16 }), t('reviewPage.activity.autoMergeEnabled', { actor: ACTOR }))
    case 'auto-merge-disabled':
      return line(h(IconClockOutlineRegular, { size: 16 }), t('reviewPage.activity.autoMergeDisabled', { actor: ACTOR }))
    case 'review-requested':
      return line(
        h(IconUserOutlineRegular, { size: 16 }),
        item.reviewer === null
          ? t('reviewPage.activity.reviewRequestedUnnamed', { actor: ACTOR })
          : t('reviewPage.activity.reviewRequested', { actor: ACTOR, reviewer: item.reviewer }),
      )
    case 'renamed':
      return line(h(IconEditOutlineRegular, { size: 16 }), t('reviewPage.activity.renamed', { actor: ACTOR, from: item.from, to: item.to }))
    case 'other':
      return line(h(IconClockOutlineRegular, { size: 16 }), `${ACTOR} ${item.text}`)
    default:
      return assertNever(item, 'ChangeRequestActivityItem.kind')
  }
}

function sendKeys(): readonly string[] {
  const platform = document.documentElement.dataset['platform'] ?? navigator.platform
  return /darwin|mac|iphone|ipad/iu.test(platform) ? ['⌘', 'Enter'] : ['Ctrl', '+', 'Enter']
}

const Composer = defineComponent({
  name: 'ReviewActivityComposer',
  props: {
    url: { type: String, required: true },
    forge: { type: String as PropType<string | null>, default: null },
    comment: { type: Function as PropType<ReviewActivityProps['comment']>, required: true },
    onPosted: { type: Function as PropType<() => void>, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    const text = ref('')
    const busy = ref(false)
    const error = ref<string | null>(null)
    const field = ref<HTMLTextAreaElement | null>(null)
    const keys = sendKeys()

    watch(text, () => {
      void nextTick(() => {
        const element = field.value
        if (element === null) return
        element.style.setProperty('height', 'auto')
        element.style.setProperty('height', `${element.scrollHeight}px`)
      })
    }, { flush: 'post', immediate: true })

    const post = async (): Promise<void> => {
      if (busy.value || text.value.trim() === '') return
      busy.value = true
      error.value = null
      const result = await props.comment(props.url, text.value)
      busy.value = false
      if (result.ok) {
        text.value = ''
        props.onPosted()
      } else if (result.error.code === 'forgePanel/action-unknown' && props.forge !== null) {
        error.value = props.t('review.unknown', { forge: props.forge })
      } else {
        error.value = props.t('reviewPage.activity.commentFailed', { message: result.error.message })
      }
    }

    return () =>
      h('div', { class: css.activityCompose }, [
        h('div', { class: css.activityComposer, 'aria-busy': busy.value }, [
          h('textarea', {
            ref: field,
            rows: 3,
            value: text.value,
            readonly: busy.value,
            'aria-label': props.t('reviewPage.activity.commentPlaceholder'),
            placeholder: props.t('reviewPage.activity.commentPlaceholder'),
            onInput: (event: Event) => { text.value = (event.target as HTMLTextAreaElement).value },
            onKeydown: (event: KeyboardEvent) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.isComposing) {
                event.preventDefault()
                void post()
              }
            },
          }),
          h('div', { class: css.activityComposerFoot }, [
            h(
              'span',
              { class: css.activityComposerHint },
              props.forge === null
                ? props.t('reviewPage.activity.commentHintPlain')
                : props.t('reviewPage.activity.commentHint', { forge: props.forge }),
            ),
            h('span', { class: css.activityComposerKeys, 'aria-hidden': 'true' }, [h(ShortcutKeys, { keys })]),
            h(
              Button,
              {
                size: 'sm',
                variant: 'primary',
                className: css.activitySend ?? '',
                disabled: busy.value || text.value.trim() === '',
                onClick: () => { void post() },
              },
              { default: () => props.t(busy.value ? 'reviewPage.activity.commenting' : 'reviewPage.activity.comment') },
            ),
          ]),
        ]),
        error.value !== null ? h('p', { class: css.activityError, role: 'alert' }, error.value) : null,
      ])
  },
})

/**
 * Render the activity of one change request.
 */
export const ReviewActivity = defineComponent({
  name: 'ReviewActivity',
  props: {
    url: { type: String, required: true },
    revision: { type: String, required: true },
    forge: { type: String as PropType<string | null>, default: null },
    read: { type: Function as PropType<ReviewActivityProps['read']>, required: true },
    comment: { type: Function as PropType<ReviewActivityProps['comment']>, required: true },
    onOpenChanges: { type: Function as PropType<() => void>, required: true },
    onOpenCommit: { type: Function as PropType<ReviewActivityProps['onOpenCommit']>, required: true },
    openLink: { type: Function as PropType<(url: string) => void>, required: true },
    now: { type: Number, required: true },
    markdown: { type: Object as PropType<MarkdownLabels>, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    const { activity, failure, reload } = useActivity(() => props.url, () => props.revision, () => props.read)
    const entries = computed(() => activityEntries(activity.value?.items ?? []))

    return () => {
      const currentActivity = activity.value
      if (currentActivity === null) return null
      return h('section', { class: css.activity, 'aria-label': props.t('reviewPage.activity'), 'data-forge-review-activity': '' }, [
        failure.value !== null
          ? h('div', { class: css.notice, role: 'status' }, [
            h('span', null, props.t('reviewPage.activity.failed', { message: failure.value })),
            h(Button, { size: 'sm', variant: 'outline', onClick: reload }, { default: () => props.t('retry') }),
          ])
          : null,
        currentActivity === undefined
          ? (failure.value === null ? ActivitySkeleton() : null)
          : h(Fragment, null, [
            currentActivity.truncated
              ? h('p', { class: css.activityOlder }, [
                props.t('reviewPage.activity.older'),
                h('button', { type: 'button', class: css.activityMore, onClick: () => { props.openLink(props.url) } }, openOnLabel(props.t, props.forge)),
              ])
              : null,
            entries.value.length === 0 ? h('p', { class: css.muted }, props.t('reviewPage.activity.empty')) : null,
            h(
              'div',
              { class: css.activityLines },
              entries.value.map(entry =>
                entry.kind === 'commits'
                  ? h(Commits, { key: entry.key, commits: entry.commits, onOpen: props.onOpenCommit, now: props.now, t: props.t })
                  : renderEvent({
                    key: entry.key,
                    item: entry.item,
                    onOpenChanges: props.onOpenChanges,
                    now: props.now,
                    markdown: props.markdown,
                    t: props.t,
                  }),
              ),
            ),
            currentActivity.viewerCanComment
              ? h(Composer, { url: props.url, forge: props.forge, comment: props.comment, onPosted: reload, t: props.t })
              : null,
          ]),
      ])
    }
  },
})
