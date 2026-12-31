import { defineComponent, h, type CSSProperties } from 'vue'
import type { z } from 'zod'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { PointerCue } from '../cue.ts'
import css from './Pointer.module.css'

type Props = PropsRuntime<'app-cast.overlay'>
type MotionProps = Pick<Props, 'width' | 'height'> & { cue: z.infer<typeof PointerCue> }

const Motion = defineComponent(
  (props: MotionProps) => {
    // Late mounts join the action in progress. Geometry-only updates keep its clock running.
    const elapsed = Math.max(0, Date.now() - props.cue.startedAt)
    return () => {
      const { fromX, fromY, x, y, toX, toY, travelMs, dragMs, clicks, holdMs, reducedMotion } =
        props.cue
      const translate = (dx: number, dy: number) =>
        `translate(${(dx / props.width) * 100}%, ${(dy / props.height) * 100}%)`
      const drag = toX !== x || toY !== y
      const style = {
        '--from': translate(fromX, fromY),
        '--at': translate(x, y),
        '--delta': translate(toX - x, toY - y),
        '--begin': `${-elapsed}ms`,
        '--press': `${travelMs - elapsed}ms`,
        '--travel': `${travelMs}ms`,
        '--drag': `${dragMs}ms`,
        '--hold': `${holdMs}ms`,
      } as CSSProperties
      return h(
        'div',
        { class: css.motion, style, 'data-static': reducedMotion || undefined },
        [
          drag
            ? h(
                'svg',
                {
                  class: css.trace,
                  viewBox: `0 0 ${props.width} ${props.height}`,
                  preserveAspectRatio: 'none',
                },
                [
                  h('line', {
                    x1: x,
                    y1: y,
                    x2: toX,
                    y2: toY,
                    'vector-effect': 'non-scaling-stroke',
                  }),
                ],
              )
            : null,
          h('div', { class: css.travel }, [
            clicks > 0 ? h('span', { class: css.ripple }) : null,
            clicks > 1 ? h('span', { class: css.ripple }) : null,
            h('div', { class: drag ? css.slide : undefined }, [
              h('span', {
                class: css.tip,
                'data-pressed': clicks > 0 || undefined,
                'data-double': clicks > 1 || undefined,
              }),
            ]),
          ]),
        ],
      )
    }
  },
  { props: ['cue', 'width', 'height'] },
)

/**
 * Ignore an unrecognized snapshot without affecting the window or other overlays.
 * @param props Provider snapshot and target dimensions supplied by the preview.
 * @returns A pointer for this action, or nothing for invalid data.
 */
export const Pointer = defineComponent(
  (props: Props) => {
    return () => {
      const cue = PointerCue.safeParse(props.data)
      if (!cue.success) return null
      return h(Motion, {
        key: cue.data.sequence,
        cue: cue.data,
        width: props.width,
        height: props.height,
      })
    }
  },
  { props: ['data', 'width', 'height', 'frameRate'] },
)
