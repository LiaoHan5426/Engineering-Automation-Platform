/** Icon action matching the document toolbar's file controls. */
import { h } from 'vue'
import type { VNodeChild } from 'vue'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './FileToolbar.module.css'

/**
 * Render one icon action in the shared file toolbar.
 */
export function FileToolbarButton({ icon, label, shortcutKeys, ...attributes }: {
  icon: VNodeChild
  label: string
  shortcutKeys?: readonly string[] | undefined
  disabled?: boolean
  onClick?: () => void
  [key: string]: unknown
}) {
  return h(
    Tooltip,
    { label, shortcutKeys, side: 'bottom', delayMs: 500 },
    {
      default: () =>
        h('button', { ...attributes, type: 'button', class: css.button, 'aria-label': label }, [icon]),
    },
  )
}
