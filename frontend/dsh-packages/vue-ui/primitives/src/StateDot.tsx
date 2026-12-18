import { defineComponent, h, shallowRef, type CSSProperties, type PropType } from 'vue'
import clsx from 'clsx'
import css from './StateDot.module.css'
import { useOngoingLoaderClock } from './useOngoingLoaderClock.ts'
import { IconCheckOutlineRegular } from './icons/index.tsx'

/**
 * State semantic: green done / amber user-attention / tertiary-grey loading /
 * red error / neutral-grey idle for a tracked subject with nothing in progress.
 */
export type StateDotState = 'done' | 'warning' | 'ongoing' | 'error' | 'idle'

const OngoingLoader = defineComponent({
  name: 'OngoingLoader',
  inheritAttrs: false,
  props: {
    edge: { type: Number, required: true },
    className: String,
  },
  setup(props) {
    const root = shallowRef<HTMLSpanElement | null>(null)
    useOngoingLoaderClock(root)
    return () => {
      const spinnerStyle = {
        width: `${props.edge}px`,
        height: `${props.edge}px`,
        '--dsh-state-dot-stroke': `${props.edge / 12}px`,
        '--dsh-state-dot-inset': `${props.edge / 16}px`,
      } as CSSProperties
      return h(
        'span',
        {
          ref: root,
          class: clsx(css.spinner, props.className),
          'data-state': 'ongoing',
          style: spinnerStyle,
          'aria-hidden': 'true',
        },
        [
          h('span', { class: css.spinnerTrack }),
          h('span', { class: css.spinnerRotor }, [
            h('span', { class: css.spinnerClip, 'data-side': 'left' }, [h('span', { class: css.spinnerArc })]),
            h('span', { class: css.spinnerClip, 'data-side': 'right' }, [h('span', { class: css.spinnerArc })]),
          ]),
        ],
      )
    }
  },
})

/** Decorative state indicator; pair it with caller-localized text for accessibility. */
export const StateDot = defineComponent({
  name: 'StateDot',
  inheritAttrs: false,
  props: {
    state: { type: String as PropType<StateDotState>, required: true },
    size: Number,
    className: String,
    appearance: { type: String as PropType<'dot' | 'step'>, default: 'dot' },
  },
  setup(props) {
    return () => {
      const edge = props.size ?? (props.state === 'ongoing' ? 14 : 10)
      if (props.state === 'ongoing') return h(OngoingLoader as never, { edge, className: props.className })
      return h(
        'span',
        {
          class: clsx(props.appearance === 'step' ? css.step : css.dot, props.className),
          'data-state': props.state,
          style: { width: `${edge}px`, height: `${edge}px` },
          'aria-hidden': 'true',
        },
        props.appearance === 'step' && props.state === 'done' ? [h(IconCheckOutlineRegular, { size: edge - 2 })] : [],
      )
    }
  },
})
