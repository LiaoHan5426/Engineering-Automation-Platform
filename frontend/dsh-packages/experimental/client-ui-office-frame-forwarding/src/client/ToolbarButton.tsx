/** Compact command buttons of the native Office view. */
import { h } from 'vue'
import {
  Button, IconChevronLeftOutlineRegular, IconChevronRightOutlineRegular, IconCloseOutlineRegular, IconPauseOutlineRegular,
  IconPlayOutlineRegular, IconRefreshOutlineRegular, Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { OfficeKey } from './locales.ts'
import css from './Editor.module.css'

const icons = {
  play: IconPlayOutlineRegular, stop: IconCloseOutlineRegular, previous: IconChevronLeftOutlineRegular,
  next: IconChevronRightOutlineRegular, pause: IconPauseOutlineRegular, resume: IconPlayOutlineRegular,
  retry: IconRefreshOutlineRegular, reconnect: IconRefreshOutlineRegular,
} satisfies Partial<Record<OfficeKey, typeof IconPlayOutlineRegular>>

/** Commands available in the Office view's controls. */
export type OfficeAction = keyof typeof icons
const labeled = new Set<OfficeAction>(['play', 'stop', 'retry', 'reconnect'])

/**
 * Keep focus while invoking a command; tooltip anchors also work for disabled controls.
 */
export function ToolbarButton({ action, label, disabled, active, onClick }: {
  action: OfficeAction
  label: string
  disabled: boolean
  active?: boolean | undefined
  onClick: () => void
}) {
  const Icon = icons[action]
  const text = labeled.has(action)
  return h(
    Tooltip,
    { label, side: 'bottom', portal: true },
    {
      default: () =>
        h('span', { class: css.toolAnchor }, [
          h(
            Button,
            {
              size: 'sm',
              variant: 'ghost',
              className: text ? css.toolButton : `${css.toolButton} ${css.iconButton}`,
              icon: h(Icon, { size: 16 }),
              disabled,
              'aria-label': label,
              'aria-pressed': active,
              onMousedown: (event: MouseEvent) => { event.preventDefault() },
              onClick,
            },
            { default: () => (text ? label : null) },
          ),
        ]),
    },
  )
}
