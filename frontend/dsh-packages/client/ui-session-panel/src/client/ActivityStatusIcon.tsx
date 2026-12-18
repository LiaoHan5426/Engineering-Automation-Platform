import { defineComponent, h, type PropType } from 'vue'
import { StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SessionPanelActivityItemStatus } from './activities.ts'
import css from './ActivityStatusIcon.module.css'

const RING_RADIUS = 6.333
const STROKE_WIDTH = 1.333
const ATTENTION_PATH = [
  'M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Z',
  'M8 4.05a.75.75 0 0 1 .75.75v3.6a.75.75 0 0 1-1.5 0V4.8a.75.75 0 0 1 .75-.75Z',
  'M8 10.32a.88.88 0 1 1 0 1.76.88.88 0 0 1 0-1.76Z',
].join('')

function assertNever(value: never): never {
  throw new Error(`unhandled activity status: ${JSON.stringify(value)}`)
}

export interface ActivityStatusIconProps {
  readonly status: SessionPanelActivityItemStatus
  readonly size?: number | undefined
}

export const ActivityStatusIcon = defineComponent({
  name: 'ActivityStatusIcon',
  inheritAttrs: false,
  props: {
    status: { type: String as PropType<SessionPanelActivityItemStatus>, required: true },
    size: { type: Number, default: 14 },
  },
  setup(props) {
    return () => {
      const { status, size } = props
      if (status === 'running') return h(StateDot, { state: 'ongoing', size })
      if (status === 'attention') {
        return h(
          'svg',
          {
            width: size,
            height: size,
            viewBox: '0 0 16 16',
            fill: 'none',
            class: css.icon,
            'data-activity-icon': 'attention',
            'aria-hidden': 'true',
          },
          [h('path', { 'fill-rule': 'evenodd', 'clip-rule': 'evenodd', fill: 'currentColor', d: ATTENTION_PATH })],
        )
      }
      let inner
      switch (status) {
        case 'waiting':
          inner = h('path', { d: 'M8 4.75V8.15L10.35 9.55', stroke: 'currentColor', 'stroke-width': STROKE_WIDTH, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
          break
        case 'done':
          inner = h('path', { d: 'M5.25 8.15L7.1 10L10.95 6.15', stroke: 'currentColor', 'stroke-width': STROKE_WIDTH, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })
          break
        case 'failed':
          inner = h('path', { d: 'M5.75 5.75L10.25 10.25M10.25 5.75L5.75 10.25', stroke: 'currentColor', 'stroke-width': STROKE_WIDTH, 'stroke-linecap': 'round' })
          break
        case 'canceled':
          inner = h('path', { d: 'M5.4 5.4L10.6 10.6', stroke: 'currentColor', 'stroke-width': STROKE_WIDTH, 'stroke-linecap': 'round' })
          break
        case 'inactive':
          inner = h('path', { d: 'M5.35 8H10.65', stroke: 'currentColor', 'stroke-width': STROKE_WIDTH, 'stroke-linecap': 'round' })
          break
        default:
          return assertNever(status)
      }
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 16 16',
          fill: 'none',
          class: css.icon,
          'data-activity-icon': status,
          'aria-hidden': 'true',
        },
        [h('circle', { cx: '8', cy: '8', r: RING_RADIUS, stroke: 'currentColor', 'stroke-width': STROKE_WIDTH }), inner],
      )
    }
  },
})
