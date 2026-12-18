/**
 * The Session recovery card in the frame-wide `shell.overlay` layer.
 */
import { computed, defineComponent, Fragment, h, shallowRef, watch } from 'vue'
import clsx from 'clsx'
import { Button, Checkbox, StateDot, type StateDotState } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HostObservable, InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { LocaleSnapshot } from '@deepseek-ai/dsh-client-locale/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {
  SessionAutoResumeDecision, SessionAutoResumeItem, SessionAutoResumeReportItem, SessionAutoResumeStatus, SessionAutoResumeView,
} from '../types.ts'
import css from './RecoveryCard.module.css'
import type { SessionAutoResumeKey } from './locales.ts'

export interface SessionAutoResumeInjected {
  readonly hooks: {
    readonly autoResume: ObservableSnapshot<SessionAutoResumeView | null>
    readonly locale: HostObservable<LocaleSnapshot>
  }
  readonly decide: (decision: SessionAutoResumeDecision) => Promise<boolean>
  readonly openSession: (sessionId: SessionId) => void
}

export type RecoveryCardProps =
  InjectFace<SessionAutoResumeInjected>
  & PropsLocale<'sessionAutoResume'>

type Translate = RecoveryCardProps['t']
type ListedItem = SessionAutoResumeItem | SessionAutoResumeReportItem

const DOT: Record<SessionAutoResumeStatus, StateDotState> = {
  'awaiting-decision': 'idle', 'queued': 'idle', 'resuming': 'ongoing', 'resumed': 'done', 'failed': 'error',
}

const REASONS: ReadonlySet<string> = new Set([
  'session/agent-busy', 'session/writer-held', 'SESSION_AUTO_RESUME_UNFLUSHED',
])

const label = (item: ListedItem, t: Translate): string => item.title ?? t('session.untitled')

function reasonText(item: ListedItem, t: Translate): string | undefined {
  const code = item.errorCode
  if (code !== undefined && REASONS.has(code)) return t(`failure.${code}` as SessionAutoResumeKey)
  return item.status === 'failed' ? t('failure.other', { message: item.error ?? '' }) : undefined
}

function summary(items: readonly ListedItem[], t: Translate): string {
  const resumed = items.filter(item => item.status === 'resumed').length
  const failed = items.filter(item => item.status === 'failed').length
  if (resumed + failed < items.length) return t('progress.running', { done: resumed + failed, total: items.length })
  if (failed > 0) return t('progress.partial', { resumed, failed, total: items.length })
  return t(resumed === 1 ? 'progress.done.one' : 'progress.done.other', { count: resumed })
}

const Rows = defineComponent((props: {
  readonly items: readonly ListedItem[]
  readonly prefix: string
  readonly t: Translate
  readonly openSession: (sessionId: SessionId) => void
}) => () => h('ul', { class: css.list }, props.items.map((item) => {
  const name = label(item, props.t)
  const reasonId = `session-auto-resume-${props.prefix}-${item.sessionId}`
  const reason = reasonText(item, props.t)
  return h('li', { key: item.sessionId }, [
    h('div', { class: css.row }, [
      h(StateDot, { state: DOT[item.status], class: css.dot }),
      h('button', {
        type: 'button',
        class: css.title,
        title: name,
        'aria-label': props.t('session.open', { title: name }),
        'aria-describedby': reason === undefined ? undefined : reasonId,
        onClick: () => { props.openSession(item.sessionId) },
      }, name),
      h('span', { class: clsx(css.status, item.status === 'failed' && css.failed) },
        props.t(`status.${item.status}` as SessionAutoResumeKey)),
    ]),
    reason !== undefined ? h('p', { class: css.reason, id: reasonId }, reason) : null,
  ])
})), { props: ['items', 'prefix', 't', 'openSession'], inheritAttrs: false })

type Send = (decision: SessionAutoResumeDecision) => void

const AwaitingRow = defineComponent((props: {
  readonly item: SessionAutoResumeItem
  readonly checked: boolean
  readonly onToggle: (sessionId: SessionId, checked: boolean) => void
  readonly t: Translate
}) => () => h('li', { class: css.row }, [
  h(Checkbox, {
    class: css.check,
    label: label(props.item, props.t),
    title: label(props.item, props.t),
    checked: props.checked,
    onChange: (next: boolean) => { props.onToggle(props.item.sessionId, next) },
  }),
]), { props: ['item', 'checked', 'onToggle', 't'], inheritAttrs: false })

const AskSection = defineComponent((props: {
  readonly awaiting: readonly SessionAutoResumeItem[]
  readonly previousRun: SessionAutoResumeView['previousRun']
  readonly selectionLimit: number
  readonly pending: boolean
  readonly send: Send
  readonly t: Translate
}) => {
  const excluded = shallowRef<ReadonlySet<SessionId>>(new Set())
  const toggle = (sessionId: SessionId, checked: boolean): void => {
    const next = new Set(excluded.value)
    if (checked) next.delete(sessionId)
    else next.add(sessionId)
    excluded.value = next
  }
  const selectAll = (checked: boolean): void => {
    excluded.value = checked ? new Set() : new Set(props.awaiting.map(item => item.sessionId))
  }
  const dismiss = (): void => {
    props.send({ resume: [], dismiss: props.awaiting.map(item => item.sessionId) })
  }
  const resumeAll = (): void => {
    props.send({ resume: props.awaiting.map(item => item.sessionId), dismiss: [] })
  }
  const resumeSelected = (): void => {
    props.send({
      resume: props.awaiting.filter(item => !excluded.value.has(item.sessionId)).map(item => item.sessionId),
      dismiss: props.awaiting.filter(item => excluded.value.has(item.sessionId)).map(item => item.sessionId),
    })
  }
  return () => {
    const bulk = props.awaiting.length > props.selectionLimit
    const selected = props.awaiting.filter(item => !excluded.value.has(item.sessionId)).map(item => item.sessionId)
    const heading = props.t(props.awaiting.length === 1 ? 'ask.heading.one' : 'ask.heading.other', { count: props.awaiting.length })
    return h('div', { class: css.section }, [
      h('h2', { class: css.heading }, heading),
      h('p', { class: css.hint }, props.t(props.previousRun === 'settled' ? 'ask.hint.settled' : 'ask.hint.unsettled')),
      bulk ? h('p', { class: css.hint }, props.t('ask.bulkHint')) : null,
      !bulk
        ? h(Fragment, null, [
            props.awaiting.length > 1
              ? h(Checkbox, {
                  class: css.check,
                  label: props.t('ask.selectAll'),
                  checked: selected.length === props.awaiting.length,
                  indeterminate: selected.length > 0 && selected.length < props.awaiting.length,
                  onChange: selectAll,
                })
              : null,
            h('ul', { class: css.list }, props.awaiting.map(item =>
              h(AwaitingRow, { key: item.sessionId, item, checked: !excluded.value.has(item.sessionId), onToggle: toggle, t: props.t }),
            )),
          ])
        : null,
      h('div', { class: css.actions }, [
        h(Button, { size: 'sm', disabled: props.pending, onClick: dismiss }, { default: () => props.t('ask.dismiss') }),
        bulk
          ? h(Button, { size: 'sm', variant: 'primary', disabled: props.pending, onClick: resumeAll }, { default: () => props.t('ask.resumeAll') })
          : h(Button, { size: 'sm', variant: 'primary', disabled: props.pending || selected.length === 0, onClick: resumeSelected }, {
              default: () => props.t('ask.resume', { count: selected.length }),
            }),
      ]),
    ])
  }
}, { props: ['awaiting', 'previousRun', 'selectionLimit', 'pending', 'send', 't'], inheritAttrs: false })

const ProgressSection = defineComponent((props: {
  readonly progress: readonly SessionAutoResumeItem[]
  readonly heading: string
  readonly setHeadingRef: (el: HTMLHeadingElement | null) => void
  readonly pending: boolean
  readonly send: Send
  readonly openSession: (sessionId: SessionId) => void
  readonly t: Translate
}) => () => {
  const done = props.progress.filter(item => item.status === 'resumed' || item.status === 'failed').length
  const close = (): void => {
    props.send({ resume: [], dismiss: props.progress.map(item => item.sessionId) })
  }
  return h('div', { class: css.section }, [
    h('div', { class: css.header }, [
      h('h2', { ref: (el) => { props.setHeadingRef(el as HTMLHeadingElement | null) }, tabindex: -1, class: css.heading }, props.heading),
      done === props.progress.length
        ? h(Button, { size: 'sm', disabled: props.pending, onClick: close }, { default: () => props.t('progress.close') })
        : null,
    ]),
    done < props.progress.length
      ? h('div', {
          class: css.track,
          role: 'progressbar',
          'aria-label': props.heading,
          'aria-valuemin': 0,
          'aria-valuemax': props.progress.length,
          'aria-valuenow': done,
        }, [
          h('div', { class: css.fill, style: { width: `${String(done / props.progress.length * 100)}%` } }),
        ])
      : null,
    h(Rows, { items: props.progress, prefix: 'current', t: props.t, openSession: props.openSession }),
  ])
}, { props: ['progress', 'heading', 'setHeadingRef', 'pending', 'send', 'openSession', 't'], inheritAttrs: false })

const EarlierRun = defineComponent((props: {
  readonly run: SessionAutoResumeView['earlierRuns'][number]
  readonly dateFormat: Intl.DateTimeFormat
  readonly pending: boolean
  readonly send: Send
  readonly openSession: (sessionId: SessionId) => void
  readonly t: Translate
}) => () => {
  const close = (): void => {
    props.send({ resume: [], dismiss: [], acknowledge: [props.run.runId] })
  }
  return h('div', { class: css.run }, [
    h('div', { class: css.header }, [
      h('h2', { class: css.heading }, props.t('earlier.title', { time: props.dateFormat.format(props.run.startedAt) })),
      h(Button, { size: 'sm', disabled: props.pending, onClick: close }, { default: () => props.t('progress.close') }),
    ]),
    h('p', { class: css.hint }, summary(props.run.items, props.t)),
    h(Rows, { items: props.run.items, prefix: props.run.runId, t: props.t, openSession: props.openSession }),
  ])
}, { props: ['run', 'dateFormat', 'pending', 'send', 'openSession', 't'], inheritAttrs: false })

export const RecoveryCard = defineComponent((props: RecoveryCardProps) => {
  const view = props.useAutoResume(current => current)
  const language = props.useLocale(snapshot => snapshot.active)
  const sentFrom = shallowRef<SessionAutoResumeView | null>(null)
  const panel = shallowRef<HTMLElement | null>(null)
  const progressHeading = shallowRef<HTMLHeadingElement | null>(null)
  let focusAfter: SessionAutoResumeView | null = null

  watch(
    view,
    (v) => {
      if (focusAfter === null || focusAfter === v) return
      focusAfter = null
      const target = progressHeading.value ?? panel.value
      target?.focus()
    },
    { flush: 'post' },
  )

  const send = (decision: SessionAutoResumeDecision): void => {
    const current = view.value
    sentFrom.value = current
    focusAfter = current
    void props.decide(decision).then((accepted) => {
      if (accepted) return
      focusAfter = null
      sentFrom.value = null
    })
  }

  return () => {
    const v = view.value
    if (v === null || (v.items.length === 0 && v.earlierRuns.length === 0)) return null
    const pending = sentFrom.value === v
    const awaiting = v.items.filter(item => item.status === 'awaiting-decision')
    const progress = v.items.filter(item => item.status !== 'awaiting-decision')
    const progressText = summary(progress, props.t)
    const askText = props.t(awaiting.length === 1 ? 'ask.heading.one' : 'ask.heading.other', { count: awaiting.length })
    let announced = ''
    if (progress.length > 0) announced = progressText
    else if (awaiting.length > 0) announced = askText
    const lang = language.value
    const dateFormat = new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : lang, { dateStyle: 'medium', timeStyle: 'short' })
    return h('section', { ref: panel, tabindex: -1, class: css.panel, 'aria-label': props.t('panel.label') }, [
      h('span', { class: css.visuallyHidden, role: 'status' }, announced),
      awaiting.length > 0
        ? h(AskSection, {
            awaiting,
            previousRun: v.previousRun,
            selectionLimit: v.selectionLimit,
            pending,
            send,
            t: props.t,
          })
        : null,
      progress.length > 0
        ? h(ProgressSection, {
            progress,
            heading: progressText,
            setHeadingRef: (el: HTMLHeadingElement | null) => { progressHeading.value = el },
            pending,
            send,
            openSession: props.openSession,
            t: props.t,
          })
        : null,
      v.earlierRuns.length > 0
        ? h('div', { class: clsx(css.section, css.earlier) }, v.earlierRuns.map(run =>
            h(EarlierRun, { key: run.runId, run, dateFormat, pending, send, openSession: props.openSession, t: props.t }),
          ))
        : null,
    ])
  }
}, { props: ['useAutoResume', 'useLocale', 'decide', 'openSession', 't'], inheritAttrs: false })
