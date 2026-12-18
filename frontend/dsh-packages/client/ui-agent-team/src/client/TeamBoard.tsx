/** Shared tasks activity projection and keyed Session panel slot views. */
import { defineComponent, h } from 'vue'
import type { TeamProjection, TeamTaskView } from '@deepseek-ai/dsh-agent-team/client'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {
  SessionPanelActivityItem, SessionPanelActivityItemStatus,
} from '@deepseek-ai/dsh-client-ui-session-panel-vue/client'
import type { PropsLocale, PropsRuntime, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation-vue/client'
import type { NS, TeamKey } from './locales.ts'
import css from './TeamBoard.module.css'

type VisibleTask = TeamTaskView & { status: Exclude<TeamTaskView['status'], 'deleted'> }

const TEAM_FAILURE_ACTIVITY_ID = '__team_failure__'

const statusKeys = {
  pending: 'status.pending', in_progress: 'status.in_progress', completed: 'status.completed',
} satisfies Record<VisibleTask['status'], TeamKey>

const activityStatuses = {
  pending: 'waiting', in_progress: 'running', completed: 'done',
} satisfies Record<VisibleTask['status'], SessionPanelActivityItemStatus>

function visibleTasks(team: TeamProjection): VisibleTask[] {
  return team.tasks.filter((task): task is VisibleTask => task.status !== 'deleted')
}

/** Project one Session's `agentTeam` projection into `SessionPanelActivityItem` rows. */
export function teamActivities(team: TeamProjection | undefined, t: TranslateNS<typeof NS>): SessionPanelActivityItem[] {
  if (!team?.enabled) return []
  const rows: SessionPanelActivityItem[] = visibleTasks(team).map((task): SessionPanelActivityItem => {
    const owner = task.ownerName ?? task.ownerId ?? t('unowned')
    const blocked = task.status === 'pending' && !task.ready
    return {
      id: task.id,
      status: activityStatuses[task.status],
      text: task.subject,
      time: null,
      action: { kind: 'expand' },
      details: {
        title: task.subject,
        statusText: blocked ? t('blocked') : t(statusKeys[task.status]),
        description: [t('hover.owner', { name: owner }), ...task.description ? [task.description] : []],
      },
    }
  })
  if (team.failure !== undefined) {
    const message = t('failure', { message: team.failure })
    rows.push({
      id: TEAM_FAILURE_ACTIVITY_ID,
      status: 'attention',
      text: message,
      time: null,
      details: { title: message },
    })
  }
  return rows
}

/** Full props of the shared-tasks expanded item content slot. */
export type TeamTaskContentProps =
  PropsRuntime<'conversation.session.panel.activity.item.content'>
  & PropsLocale<typeof NS>

/** Render one expanded shared task's description and owner line. */
export const TeamTaskContent = defineComponent((props: TeamTaskContentProps) => {
  const team = props.useProjection('agentTeam')
  return () => {
    const current = team.value
    const task = current?.enabled === true
      ? visibleTasks(current).find(candidate => candidate.id === props.itemId)
      : undefined
    if (task === undefined) return null
    const owner = task.ownerName ?? task.ownerId ?? props.t('unowned')
    return h('div', { class: css.details, 'data-team-task-details': '' }, [
      task.description ? h('p', { class: css.description }, task.description) : null,
      h('p', { class: css.owner, 'data-team-task-owner': '' }, [
        h('span', { class: css.ownerLabel }, `${props.t('owner')}: `),
        h(Tooltip, { label: owner, onlyWhenClipped: true, delayMs: 500, portal: true, side: 'top' }, {
          default: () => h('span', { class: css.ownerValue }, owner),
        }),
      ]),
    ])
  }
}, { props: ['itemId', 'useProjection', 't'], inheritAttrs: false })
