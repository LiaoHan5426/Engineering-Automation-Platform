/**
 * Session list lines of a Session that works in the worktree it started in (Vue 3).
 */

import { defineComponent, h } from 'vue'
import { IconGitBranchOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace-vue/client'
import type {} from '@deepseek-ai/dsh-experimental-worktree/types'
import { branchLabel } from './branch-name.ts'
import type { NS } from './locales.ts'
import css from './SessionListWorktree.module.css'

/** Full props of the hover card section. */
export type SessionHoverWorktreeProps = PropsRuntime<'sidebar.session.row.hover'> & PropsLocale<typeof NS>

/**
 * Render the worktree section of a Session's hover card.
 */
export const SessionHoverWorktree = defineComponent<SessionHoverWorktreeProps>(
  (props) => {
    const worktree = props.useSessions(state => state.byId[props.sessionId]?.projectionValues?.sessionWorktree ?? null)
    return () => {
      const current = worktree.value
      if (current === null) return null
      const base = current.from === null ? current.baseCommit.slice(0, 7) : branchLabel(current.from)
      return h('div', { class: css.hoverItem, 'data-forge-session-hover-worktree': '' }, [
        h('span', { class: css.hoverIcon, 'aria-hidden': 'true' }, [h(IconGitBranchOutlineRegular, { size: 12 })]),
        h('span', { class: css.hoverBody }, [
          h('span', { class: css.hoverBranch }, current.branch),
          h('span', { class: css.hoverNote }, props.t('list.worktreeFrom', { base })),
        ]),
      ])
    }
  },
  {
    name: 'SessionHoverWorktree',
    props: ['sessionId', 'useSessions', 't'],
  },
)
