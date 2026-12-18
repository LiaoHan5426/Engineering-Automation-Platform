/**
 * Background-job plugin, browser half: reports each Session's jobs through
 * `sessionPanelActivities` and registers the keyed section icon and lazy expanded
 * terminal output slot.
 */
import { h } from 'vue'
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { JobView } from '@deepseek-ai/dsh-api-job-controller/client'
import { IconTerminalOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SessionPanelActivityItem } from '@deepseek-ai/dsh-client-ui-session-panel-vue/client'
import {
  jobActivities, JobHoverCommand, JobOutputPanel,
  type JobHoverCommandInjected, type JobOutputPanelInjected,
} from './JobActivityViews.tsx'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer-vue/client'
import type {} from '@deepseek-ai/dsh-client-ui-session-vue/client'
import { en, ja, es, fr, de, ru, pt, NS, zh, type JobKey } from './locales.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Background-job list copy. */
    'job': JobKey
  }
}

/** Required services: the jobs rosters, observations, and kill, the slot registry, and dictionaries. */
export const inject = ['jobs', 'slots', 'locale']

const NO_ROWS: readonly JobView[] = []

function JobsActivityIcon() {
  return h(IconTerminalOutlineRegular, { size: 16 })
}

/** Client plugin body. */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'ui-jobs: dictionaries')
  const t = ctx.locale.bind(NS)
  const jobs = ctx.jobs
  ctx.inject(['sessionPanelActivities', 'uiSession'], (scope) => {
    const uiSession = scope.uiSession
    scope.effect(() => scope.sessionPanelActivities.register({
      id: 'background-jobs',
      order: 300,
      title: () => t('list.aria'),
      observe: (sessionId) => {
        const key = String(sessionId)
        let cachedRows: readonly JobView[] | undefined
        let cachedRevision = -1
        let cachedMayKill: boolean | undefined
        let cached: readonly SessionPanelActivityItem[] = []
        let mayKill = false
        const stopHandlers = new Map<string, () => Promise<boolean>>()
        const stopHandler = (jobId: JobView['id']): () => Promise<boolean> => {
          const idKey = String(jobId)
          let handler = stopHandlers.get(idKey)
          if (handler === undefined) {
            handler = async () => (await jobs.kill(sessionId, jobId)).ok
            stopHandlers.set(idKey, handler)
          }
          return handler
        }
        return {
          getSnapshot: () => {
            const rows = jobs.state.getSnapshot().rows[key] ?? NO_ROWS
            const revision = ctx.locale.getSnapshot().revision
            if (rows !== cachedRows || revision !== cachedRevision || mayKill !== cachedMayKill) {
              cachedRows = rows
              cachedRevision = revision
              cachedMayKill = mayKill
              cached = jobActivities(rows, { mayKill, stopHandler, t })
            }
            return cached
          },
          subscribe: (listener) => {
            let initializing = true
            let active = true
            mayKill = false
            const offs: (() => void)[] = [
              jobs.state.subscribe(listener),
              ctx.locale.subscribe(listener),
              jobs.watchRows(sessionId),
              uiSession.whenAccess(sessionId, 'job/kill', () => {
                mayKill = true
                if (!initializing && active) listener()
                return () => {
                  mayKill = false
                  if (!initializing && active) listener()
                }
              }),
            ]
            initializing = false
            return () => {
              active = false
              for (const off of offs) off()
            }
          },
        }
      },
    }), 'ui-jobs: activity')
  })
  ctx.slots.inject(
    'conversation.session.panel.activity.icon',
    () => ctx.slots.register({
      name: 'conversation.session.panel.activity.icon',
      key: 'background-jobs',
    }, JobsActivityIcon),
  )
  ctx.slots.inject(
    'conversation.session.panel.activity.item.details',
    () => ctx.slots.register({
      name: 'conversation.session.panel.activity.item.details',
      key: 'background-jobs',
      inject: (): JobHoverCommandInjected => ({
        hooks: { jobs: ctx.jobs.state },
      }),
    }, JobHoverCommand),
  )
  ctx.slots.inject(
    'conversation.session.panel.activity.item.content',
    () => ctx.slots.register({
      name: 'conversation.session.panel.activity.item.content',
      key: 'background-jobs',
      locale: NS,
      inject: (): JobOutputPanelInjected => ({
        hooks: { jobs: ctx.jobs.state },
        observe: (sessionId, id) => ctx.jobs.observe(sessionId, id),
      }),
    }, JobOutputPanel),
  )
}
