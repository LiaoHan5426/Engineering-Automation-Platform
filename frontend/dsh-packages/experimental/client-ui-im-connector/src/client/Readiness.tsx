/** The readiness of one bot's platform application, as the done step and the Check setup dialog show it. */
import { h, onBeforeUnmount, ref } from 'vue'
import type { Ref } from 'vue'
import { StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ImBotId, ImBotReadinessView } from '../types.ts'
import { failureText, isAwaitingIssue, issueText, type Translate } from './copy.ts'
import css from './Dialog.module.css'

/** One readiness check as a dialog holds it. */
export type ReadinessCheck =
  | { readonly kind: 'checking' }
  | { readonly kind: 'done'; readonly readiness: ImBotReadinessView }
  | { readonly kind: 'failed'; readonly error: unknown }

/**
 * Run readiness checks for a dialog: each start supersedes the previous check, and unmounting aborts the running one.
 */
export function useReadinessCheck(
  check: (id: ImBotId, signal: AbortSignal) => Promise<ImBotReadinessView>,
): readonly [Ref<ReadinessCheck | undefined>, (id: ImBotId) => void] {
  const state = ref<ReadinessCheck | undefined>()
  let running: AbortController | undefined
  onBeforeUnmount(() => { running?.abort() })
  const start = (id: ImBotId): void => {
    running?.abort()
    const controller = new AbortController()
    running = controller
    state.value = { kind: 'checking' }
    check(id, controller.signal).then(
      (readiness) => { if (!controller.signal.aborted) state.value = { kind: 'done', readiness } },
      (error: unknown) => { if (!controller.signal.aborted) state.value = { kind: 'failed', error } },
    )
  }
  return [state, start]
}

/**
 * Render one readiness check.
 */
export function Readiness({ check, t }: { readonly check: ReadinessCheck; readonly t: Translate }) {
  switch (check.kind) {
    case 'checking':
      return h('p', { class: css.readinessLine, role: 'status' }, [h(StateDot, { state: 'ongoing' }), t('checking')])
    case 'failed':
      return h('p', { class: css.readinessLine, role: 'status' }, [
        h(StateDot, { state: 'warning' }),
        t('readinessUnknown', { error: failureText(check.error, t).summary }),
      ])
    case 'done': {
      const { readiness } = check
      if (readiness.kind === 'ready') {
        return h('p', { class: css.readinessLine, role: 'status' }, [h(StateDot, { state: 'done' }), t('ready')])
      }
      if (readiness.kind === 'unknown') {
        return h('p', { class: css.readinessLine, role: 'status' }, [
          h(StateDot, { state: 'warning' }),
          t('readinessUnknown', { error: readiness.error }),
        ])
      }
      const awaiting = readiness.issues.every(isAwaitingIssue)
      return h('div', { class: css.readiness }, [
        h('p', { class: css.readinessLine, role: 'status' }, [
          h(StateDot, { state: awaiting ? 'ongoing' : 'warning' }),
          t(awaiting ? 'awaitingApproval' : 'issues'),
        ]),
        h(
          'ul',
          { class: css.issues, 'aria-label': t('issues') },
          readiness.issues.map((issue) => {
            const linkLabel = t(isAwaitingIssue(issue) ? 'viewOnPlatform' : 'resolve')
            return h('li', { key: issue.code, class: css.issue }, [
              h('span', null, issueText(issue, t)),
              issue.items !== undefined && issue.items.length > 0
                ? h('span', { class: css.issueItems }, issue.items.join(', '))
                : null,
              issue.url === undefined
                ? null
                : h('a', { class: css.issueLink, href: issue.url, target: '_blank', rel: 'noreferrer' }, linkLabel),
            ])
          }),
        ),
      ])
    }
  }
}
