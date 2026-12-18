/**
 * The details of one Session panel row, shown in the row's HoverCard. The
 * plugin offers it as the `conversation.session.panel.details` Component
 * Factory, so the rows of every section describe themselves alike.
 */
import { defineComponent, Fragment, h, type VNodeChild } from 'vue'
import { IconClockOutlineRegular, IconDatabaseOutlineRegular, StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PanelDetailsFact, PanelDetailsProps } from './slots.ts'
import css from './PanelDetails.module.css'

const factIcons = {
  tokens: IconDatabaseOutlineRegular,
  duration: IconClockOutlineRegular,
} satisfies Record<PanelDetailsFact['kind'], typeof IconClockOutlineRegular>

/**
 * Internal props allowing `ActivitySection` to pass its rendered status glyph
 * and optional custom body without widening the public Factory contract.
 */
export interface PanelDetailsRenderProps extends PanelDetailsProps {
  readonly statusIcon?: VNodeChild
  readonly body?: VNodeChild
}

/**
 * Render a row's details on the theme-following HoverCard surface:
 * title, state (icon, label, and optional time), description lines, optional
 * custom body, and optional usage measures. Absent or empty parts render nothing.
 */
export const PanelDetails = defineComponent((props: PanelDetailsRenderProps) => {
  return () => {
    const lines = props.lines ?? []
    const facts = props.facts ?? []
    const leadingIcon = props.statusIcon ?? (props.status?.state === undefined ? undefined : h(StateDot, { state: props.status.state }))
    return h('div', { class: css.details, 'data-session-panel-details': '' }, [
      props.title !== undefined ? h('div', { class: css.title }, props.title) : null,
      props.status !== undefined
        ? h('div', { class: css.status, 'data-panel-details-status': '' }, [
            leadingIcon !== undefined ? h('span', { class: css.statusIcon, 'aria-hidden': 'true' }, [leadingIcon]) : null,
            h('span', null, props.status.label),
            props.status.time !== undefined && props.status.time !== ''
              ? h(Fragment, null, [
                  h('span', { class: css.statusSep, 'aria-hidden': 'true' }, '·'),
                  h('span', { class: css.statusTime }, props.status.time),
                ])
              : null,
          ])
        : null,
      ...lines.map((line, index) => h('div', { key: index, class: css.line }, line)),
      props.body !== undefined ? h('div', { class: css.body }, [props.body]) : null,
      facts.length > 0
        ? h('div', { class: css.facts }, facts.map((fact) => {
            const Icon = factIcons[fact.kind]
            return h('span', { key: fact.kind, class: css.fact, 'data-fact': fact.kind }, [
              h('span', { class: css.factIcon, 'aria-hidden': 'true' }, [h(Icon)]),
              fact.label,
            ])
          }))
        : null,
    ])
  }
}, { props: ['title', 'status', 'lines', 'facts', 'statusIcon', 'body'], inheritAttrs: false })
