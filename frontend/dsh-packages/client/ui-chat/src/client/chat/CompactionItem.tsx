// The marker stays at the checkpoint position and opens the associated summary.

import { defineComponent, h, onBeforeUnmount, shallowRef, watch } from 'vue'
import {
  IconApiOutlineRegular,
  IconChevronRightOutlineRegular,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { ChatViewSlotProps } from '../contract/slots.ts'
import type { CompactionSummaryNode } from '../contract/snapshot.ts'
import a11yCss from './accessibility.module.css'
import css from './MessageItem.module.css'

/** Session-bound checkpoint navigation for manual and automatic compaction rows. */
export interface CompactionRowInjected {
  hooks: { compactionPreview: ObservableSnapshot<boolean> }
  openCompaction: (seq: number, signal: AbortSignal) => Promise<string | null>
}

interface CompactionItemProps {
  openCompaction?: CompactionRowInjected['openCompaction'] | undefined
  node: CompactionSummaryNode
  /** Optional command title for a manual compaction folded into this marker. */
  title?: string
  /** Command settlement text used when structured compaction counts are unavailable. */
  fallbackSummary?: string | null
  /** The owning view's locale seat. */
  t: ChatViewSlotProps['t']
}

/**
 * Renders the model-history compaction marker.
 * @param props - the marker node off the snapshot cache and the Sidebar opener.
 * @returns the marker row; disabled while no Sidebar tab type opens checkpoints.
 */
export const CompactionItem = defineComponent((props: CompactionItemProps) => {
  let pending: AbortController | null = null
  const opening = shallowRef(false)
  const failure = shallowRef<string | null>(null)
  const reset = () => {
    pending?.abort()
    pending = null
    opening.value = false
    failure.value = null
  }
  watch(() => [props.node.seq, props.node.summaryEventSeq, props.openCompaction] as const, reset)
  onBeforeUnmount(() => {
    pending?.abort()
    pending = null
  })
  const open = async (): Promise<void> => {
    const summarySeq = props.node.summaryEventSeq
    if (props.openCompaction === undefined || summarySeq === null || pending !== null) return
    const controller = new AbortController()
    pending = controller
    opening.value = true
    failure.value = null
    try {
      const result = await props.openCompaction(summarySeq, controller.signal)
      if (!controller.signal.aborted) failure.value = result
    } catch (error) {
      if (!controller.signal.aborted) failure.value = error instanceof Error ? error.message : String(error)
    } finally {
      if (pending === controller) pending = null
      if (!controller.signal.aborted) opening.value = false
    }
  }
  return () => {
    const { node, openCompaction, title, fallbackSummary, t } = props
    const available = openCompaction !== undefined && node.summaryEventSeq !== null
    const summary = node.shadowedItemCount !== null && node.shadowedTokenCount !== null
      ? t('message.compaction.completed', {
        items: node.shadowedItemCount,
        tokens: node.shadowedTokenCount,
      })
      : fallbackSummary ?? t('message.compaction.landed')
    const action = t('message.compaction.open')
    return h('div', { class: css.compactionRow }, [
      h(Tooltip, { label: action, side: 'top', portal: true, delayMs: 200, disabled: !available }, {
        default: () => h('button', {
          type: 'button',
          class: css.compactionButton,
          disabled: !available || opening.value,
          'aria-busy': opening.value,
          'data-compaction-seq': node.seq,
          onClick: () => { void open() },
        }, [
          h('span', { class: css.compactionLeading, 'aria-hidden': true }, [
            h('span', { class: css.compactionContextIcon, 'data-compaction-icon': 'context' }, [
              h(IconApiOutlineRegular, null),
            ]),
            h('span', { class: css.compactionOpenIcon, 'data-compaction-icon': 'open' }, [
              h(IconChevronRightOutlineRegular, null),
            ]),
          ]),
          h('span', { class: css.compactionTitle }, [title ?? t('message.compaction')]),
          h('span', { class: css.compactionSep, 'aria-hidden': true }),
          h('span', { class: css.compactionSummary }, [summary]),
          available ? h('span', { class: a11yCss.visuallyHidden }, [action]) : null,
        ]),
      }),
      failure.value !== null ? h('p', { role: 'alert' }, [failure.value]) : null,
    ])
  }
}, { name: 'CompactionItem', inheritAttrs: false, props: ['node', 'openCompaction', 'title', 'fallbackSummary', 't'] })
