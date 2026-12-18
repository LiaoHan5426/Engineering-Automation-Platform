/**
 * Background-job activity item projection and lazy streaming terminal output
 * drawer (`conversation.session.panel.activity.item.content`).
 */
import { computed, defineComponent, h, watch } from 'vue'
import type { JobsSnapshot, JobView } from '@deepseek-ai/dsh-api-job-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { TerminalBlock, type TerminalBlockLabels } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SessionPanelActivityItem, SessionPanelActivityItemStatus } from '@deepseek-ai/dsh-client-ui-session-panel-vue/client'
import type { InjectFace, PropsLocale, PropsRuntime, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { NS } from './locales.ts'
import css from './JobActivityViews.module.css'

const ACTIVITY_STATUS: Record<JobView['status'], SessionPanelActivityItemStatus> = {
  running: 'running',
  stopping: 'running',
  completed: 'done',
  killed: 'canceled',
  failed: 'failed',
}

function activityStatusOf(job: JobView): SessionPanelActivityItemStatus {
  if (job.status === 'completed' && job.exitCode !== undefined && job.exitCode !== 0) return 'failed'
  return ACTIVITY_STATUS[job.status]
}

function stateLabelOf(job: JobView, t: TranslateNS<typeof NS>): string {
  if (job.progress !== undefined) return job.progress
  if (job.detail !== undefined) return job.detail
  if (job.status === 'completed' && job.exitCode !== undefined && job.exitCode !== 0) {
    return t('terminal.exitCode', { code: job.exitCode })
  }
  return statusLabel(job.status, t)
}

function assertNever(value: never): never {
  throw new Error(`unhandled job status: ${JSON.stringify(value)}`)
}

const JOB_HOVER_COMMAND_MAX_CHARS = 200

function jobTitleOf(kind: string, t: TranslateNS<typeof NS>): string {
  if (kind === 'bash') return t('hover.title.bash')
  if (kind === 'pwsh') return t('hover.title.pwsh')
  return t('hover.title.other', { kind })
}

function truncateJobCommand(command: string): string {
  if (command.length <= JOB_HOVER_COMMAND_MAX_CHARS) return command
  return `${command.slice(0, JOB_HOVER_COMMAND_MAX_CHARS)}…`
}

function isLive(job: JobView): boolean {
  return job.status === 'running' || job.status === 'stopping'
}

function isObservable(job: JobView): boolean {
  return isLive(job) || job.output.total > 0
}

function statusLabel(status: JobView['status'], t: TranslateNS<typeof NS>): string {
  switch (status) {
    case 'running': return t('status.running')
    case 'stopping': return t('status.stopping')
    case 'completed': return t('status.completed')
    case 'killed': return t('status.killed')
    case 'failed': return t('status.failed')
    default: return assertNever(status)
  }
}

function terminalLabels(t: TranslateNS<typeof NS>): TerminalBlockLabels {
  return {
    commandLine: line => t('terminal.commandLine', { n: line }),
    signal: signal => t('terminal.signal', { signal }),
    exitCode: code => t('terminal.exitCode', { code }),
    noExitCode: t('terminal.noExitCode'),
    running: t('terminal.running'),
    failed: t('terminal.failed'),
    done: t('terminal.done'),
    copy: t('terminal.copy'),
    copied: t('terminal.copied'),
    noOutput: t('terminal.noOutput'),
    collapseAria: t('terminal.collapseAria'),
    collapse: t('terminal.collapse'),
    expandAria: hidden => t('terminal.expandAria', { n: hidden }),
    expand: hidden => t('terminal.expand', { n: hidden }),
  }
}

/** Project one Session's background jobs into `SessionPanelActivityItem` rows. */
export function jobActivities(
  rows: readonly JobView[],
  options: {
    readonly mayKill: boolean
    readonly stopHandler: (jobId: JobView['id']) => () => Promise<boolean>
    readonly t: TranslateNS<typeof NS>
  },
): SessionPanelActivityItem[] {
  const { mayKill, stopHandler, t } = options
  return rows.map((job): SessionPanelActivityItem => {
    const live = isLive(job)
    const stateLabel = stateLabelOf(job, t)
    const durationMs = live ? undefined : Math.max(0, (job.finishedAt ?? job.startedAt) - job.startedAt)
    return {
      id: String(job.id),
      status: activityStatusOf(job),
      text: job.label,
      time: live ? job.startedAt : (job.finishedAt ?? job.startedAt),
      weight: live ? undefined : 0,
      action: isObservable(job) ? { kind: 'expand' } : undefined,
      onStop: job.status === 'running' && mayKill ? stopHandler(job.id) : undefined,
      details: {
        title: jobTitleOf(job.kind, t),
        statusText: stateLabel,
        usage: durationMs === undefined ? undefined : { durationMs },
      },
    }
  })
}

export interface JobHoverCommandInjected {
  readonly hooks: {
    readonly jobs: {
      getSnapshot(): JobsSnapshot
      subscribe(listener: () => void): () => void
    }
  }
}

export type JobHoverCommandProps =
  PropsRuntime<'conversation.session.panel.activity.item.details'>
  & InjectFace<JobHoverCommandInjected>

export const JobHoverCommand = defineComponent((props: JobHoverCommandProps) => {
  const job = props.useJobs(state => state.rows[props.sessionId]?.find(candidate => String(candidate.id) === props.itemId))
  return () => {
    const current = job.value
    if (current === undefined) return null
    return h('code', { class: css.hoverCommand, 'data-job-hover-command': '' }, truncateJobCommand(current.label))
  }
}, { props: ['sessionId', 'itemId', 'useJobs'], inheritAttrs: false })

export interface JobOutputPanelInjected {
  readonly hooks: {
    readonly jobs: {
      getSnapshot(): JobsSnapshot
      subscribe(listener: () => void): () => void
    }
  }
  readonly observe: (sessionId: SessionId | undefined, id: JobView['id']) => () => void
}

export type JobOutputPanelProps =
  PropsRuntime<'conversation.session.panel.activity.item.content'>
  & PropsLocale<typeof NS>
  & InjectFace<JobOutputPanelInjected>

export const JobOutputPanel = defineComponent((props: JobOutputPanelProps) => {
  const job = props.useJobs(state => state.rows[props.sessionId]?.find(candidate => String(candidate.id) === props.itemId))
  const view = props.useJobs(state => state.observed[props.itemId])
  const labels = computed(() => terminalLabels(props.t))
  const observableJobId = computed(() => {
    const current = job.value
    return current !== undefined && isObservable(current) ? current.id : undefined
  })

  watch(
    () => [props.sessionId, observableJobId.value, props.observe] as const,
    ([sessionId, id, observe], _prev, onCleanup) => {
      if (id === undefined) return
      const stop = observe(sessionId, id)
      onCleanup(stop)
    },
    { immediate: true },
  )

  return () => {
    const currentJob = job.value
    const currentView = view.value
    if (currentJob === undefined || currentView === undefined) return null
    return h('div', { class: css.panel, 'data-job-output-panel': props.itemId }, [
      currentView.gapBefore ? h('div', { class: css.notice }, props.t('output.gap')) : null,
      currentView.error !== undefined
        ? h('div', { class: `${css.notice} ${css.noticeError}` }, props.t('output.error', { error: currentView.error }))
        : null,
      h(TerminalBlock, {
        command: currentJob.label,
        output: currentView.text,
        running: isLive(currentJob),
        copyText: currentJob.label,
        runStateDot: false,
        maxLines: Number.POSITIVE_INFINITY,
        labels: labels.value,
      }),
    ])
  }
}, { props: ['sessionId', 'itemId', 'useJobs', 'observe', 't'], inheritAttrs: false })
