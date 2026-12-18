/** Header line shared by the started `cordis_run`, `cordis_stop`, and `cordis_undefine` cards. */
import { defineComponent, Fragment, h, type VNodeChild } from 'vue'
import { DisclosureRow, IconInspectOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './CordisRunRow.module.css'

const noop = (): void => undefined

export interface CordisCallHeaderProps {
  readonly icon: VNodeChild
  readonly title: string
  readonly summary: string
  readonly failed: boolean
  readonly status?: string | undefined
  readonly inspect?: (() => void) | undefined
  readonly inspectLabel: string
}

export const CordisCallHeader = defineComponent((props: CordisCallHeaderProps) => {
  return () => h(DisclosureRow, {
    icon: props.icon,
    title: props.title,
    open: false,
    expandable: false,
    onToggle: noop,
    rowClassName: css.row,
    leadingClassName: css.icon,
    titleClassName: css.title,
    contentClassName: css.content,
    collapsedContent: h(Fragment, null, [
      h('span', { class: css.separator, 'aria-hidden': true }),
      h('span', { class: props.failed ? css.error : css.summary }, props.summary),
      props.status !== undefined ? h('span', { class: css.status }, props.status) : null,
      props.inspect !== undefined
        ? h('button', { type: 'button', class: css.inspect, 'aria-label': props.inspectLabel, onClick: props.inspect }, [
            h(IconInspectOutlineRegular),
          ])
        : null,
    ]),
  })
}, { props: ['icon', 'title', 'summary', 'failed', 'status', 'inspect', 'inspectLabel'], inheritAttrs: false })
