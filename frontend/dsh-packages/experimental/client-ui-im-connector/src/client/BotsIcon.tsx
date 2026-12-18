/** Decorative occupant of the IM bots sidebar entry. */
import { h } from 'vue'
import { IconPaperPlaneOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-vue/client'

/**
 * Render the paper-plane glyph at the size the sidebar asks for.
 */
export function BotsIcon({ size }: PropsRuntime<'sidebar.panellist'>) {
  return h(IconPaperPlaneOutlineRegular, { size })
}
