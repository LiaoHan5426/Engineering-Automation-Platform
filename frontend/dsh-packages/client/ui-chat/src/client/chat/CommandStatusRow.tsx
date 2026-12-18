import { defineComponent, Fragment, h, shallowRef, type PropType } from 'vue'
import type { ChatViewSlotProps } from '../contract/slots.ts'
import { DisclosureRow, IconApiOutlineRegular, TextShimmer } from '@deepseek-ai/dsh-client-ui-primitives/client'
import a11yCss from './accessibility.module.css'
import css from './CommandStatusRow.module.css'

type CommandRowState = 'running' | 'ok' | 'error'

export const CommandStatusRow = defineComponent({
  name: 'CommandStatusRow',
  inheritAttrs: false,
  props: {
    title: { type: String, required: true },
    state: { type: String as PropType<CommandRowState>, required: true },
    summary: { type: String, required: true },
    body: { type: String as PropType<string | null>, default: null },
    t: { type: Function as PropType<ChatViewSlotProps['t']>, required: true },
  },
  setup(props) {
    const expanded = shallowRef(false)
    return () => {
      const running = props.state === 'running'
      const open = expanded.value && props.body !== null
      const collapsedContent = h(Fragment, null, [
        h('span', { class: css.separator, 'data-shimmer-decoration': '', 'aria-hidden': 'true' }),
        h('span', { class: css.summary, 'data-error': props.state === 'error' || undefined }, [
          h(TextShimmer, null, { default: () => props.summary }),
        ]),
      ])
      return h('div', { class: css.root, 'data-variant': 'others', 'data-state': props.state }, [
        props.state === 'running' ? h('span', { class: a11yCss.visuallyHidden }, [props.t('row.running')]) : null,
        props.state === 'error' ? h('span', { class: a11yCss.visuallyHidden }, [props.t('row.failed')]) : null,
        h(
          DisclosureRow,
          {
            leadingClassName: css.leading,
            titleClassName: css.title,
            icon: h(IconApiOutlineRegular, { size: 14 }),
            title: props.title,
            running,
            open,
            expandable: props.body !== null,
            expandOnRowClick: true,
            keepContentWhenOpen: true,
            onToggle: () => {
              expanded.value = !expanded.value
            },
            collapsedContent,
          },
          {
            default: () => (open ? h('pre', { class: css.body, 'data-error': props.state === 'error' || undefined }, [props.body]) : null),
          },
        ),
      ])
    }
  },
})
