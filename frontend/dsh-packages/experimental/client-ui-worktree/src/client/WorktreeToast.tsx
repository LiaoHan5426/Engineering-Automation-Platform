/** App-wide notice for worktree actions, rendered outside the surfaces so it outlives them (Vue 3). */

import { defineComponent, h } from 'vue'
import { IconWarningOutlineRegular, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { NS } from './locales.ts'
import type { WorktreeNotices } from './notices.ts'

/** Full props of the `shell.overlay` entry. */
export type WorktreeToastProps = PropsLocale<typeof NS> & InjectFace<Pick<WorktreeNotices, 'hooks' | 'dismiss'>>

/**
 * Render the current notice: a success notice, or a failure warning.
 */
export const WorktreeToast = defineComponent<WorktreeToastProps>(
  (props) => {
    const notice = props.useNotice(value => value)
    return () => {
      const shown = notice.value
      if (shown === null) return null
      const text = props.t(shown.key, shown.params)
      const key = `worktree-ui-${String(shown.seq)}`
      return shown.tone === 'success'
        ? h(Toast, { key, text, tone: 'success', onDone: props.dismiss })
        : h(Toast, { key, text, icon: h(IconWarningOutlineRegular), onDone: props.dismiss })
    }
  },
  {
    name: 'WorktreeToast',
    props: ['useNotice', 'dismiss', 't'],
  },
)
