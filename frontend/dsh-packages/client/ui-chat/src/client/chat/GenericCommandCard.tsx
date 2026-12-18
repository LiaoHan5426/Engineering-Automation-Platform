import { defineComponent, h } from 'vue'
import type { ChatViewSlotProps, CommandRowOwnerProps } from '../contract/slots.ts'
import { CommandStatusRow } from './CommandStatusRow.tsx'

export interface GenericCommandCardProps extends CommandRowOwnerProps {
  t: ChatViewSlotProps['t']
  runningSummary?: string | undefined
}

export const GenericCommandCard = defineComponent((props: GenericCommandCardProps) => {
  return () => {
    const text = props.node.outcome?.text
    const summary =
      props.node.outcome === null ? props.runningSummary ?? props.t('command.running') : (text ?? (props.node.outcome.kind === 'error' ? props.t('command.failed') : props.t('command.done')))
    const title = props.node.name ?? props.t('command.title')
    const state =
      props.node.outcome === null ? 'running' : props.node.outcome.kind === 'error' ? 'error' : 'ok'
    const body = text !== undefined && text.includes('\n') ? text : null
    return h(CommandStatusRow, { title, state, summary, body, t: props.t })
  }
}, {
  name: 'GenericCommandCard',
  inheritAttrs: false,
  props: ['node', 't', 'runningSummary'] as never,
})
