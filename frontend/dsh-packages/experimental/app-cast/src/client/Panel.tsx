/** One capture's floating preview panel: the picture moves it, a corner resizes it, and a round button closes it. */
import { defineComponent, Fragment, h, onBeforeUnmount, onMounted, ref } from 'vue'
import type { PropType } from 'vue'
import { IconCloseOutlineRegular, IconLoadingOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { AppCastMedia, AppCastState } from '../types.ts'
import type { AttachDisplay } from './display.ts'
import type { FloatLayerProps } from './FloatLayer.tsx'
import type { CastPanel } from './floats.ts'
import { failureKey } from './locales.ts'
import {
  drawnRect, movedFrame, resizedRect, sameRect, type DragFrame, type FloatBounds, type FloatCorner, type FloatRect,
} from './float-geometry.ts'
import css from './FloatLayer.module.css'

/** One panel's capture, geometry and copy, with the layer operations it calls. */
export type PanelProps = {
  readonly state: AppCastState
  readonly panel: CastPanel
  readonly bounds: FloatBounds
  /** Stacking rank among the shown panels; 1 is the lowest. */
  readonly depth: number
} & Pick<FloatLayerProps, 't' | 'raise' | 'move' | 'resize' | 'dismiss' | 'retry' | 'openPermissions' | 'attach' | 'reducedMotion'>

/** A press being followed: its pointer, the dragged corner (none for a move), and the panel as drawn at the press. */
interface Gesture {
  readonly pointerId: number
  readonly corner: FloatCorner | undefined
  readonly x: number
  readonly y: number
  readonly start: FloatRect
  readonly bounds: FloatBounds
  readonly resist: boolean
}

const CORNERS: readonly FloatCorner[] = ['nw', 'ne', 'sw', 'se']

/** Keep the pointer's events on the pressed element until the gesture ends; jsdom has no pointer capture. */
function capture(element: HTMLElement, pointerId: number): void {
  if (typeof element.setPointerCapture === 'function') element.setPointerCapture(pointerId)
}

/** Where a gesture draws the panel for a pointer position, and what its release keeps. */
function frameOf(gesture: Gesture, x: number, y: number, ratio: number): DragFrame {
  const dx = x - gesture.x
  const dy = y - gesture.y
  if (gesture.corner === undefined) return movedFrame(gesture.start, dx, dy, gesture.bounds, gesture.resist)
  const resized = resizedRect(gesture.start, gesture.corner, dx, dy, ratio, gesture.bounds)
  return { drawn: resized, kept: resized }
}

/**
 * The capture's frames. The element attaches the receive channel when it mounts and detaches it when it unmounts.
 */
const Screen = defineComponent({
  name: 'Screen',
  props: {
    media: { type: Object as PropType<AppCastMedia>, required: true },
    attach: { type: Function as PropType<AttachDisplay>, required: true },
    failure: { type: String, required: true },
  },
  setup(props) {
    const error = ref<string>()
    const el = ref<HTMLDivElement | null>(null)
    let detach: (() => void) | void

    onMounted(() => {
      if (el.value !== null) {
        detach = props.attach(el.value, props.media, (msg) => { error.value = msg })
      }
    })
    onBeforeUnmount(() => {
      if (typeof detach === 'function') detach()
      detach = undefined
    })

    return () =>
      h(Fragment, null, [
        h('div', { ref: el, class: css.screen }),
        error.value !== undefined ? h('p', { class: css.notice, role: 'alert' }, `${props.failure} ${error.value}`) : null,
      ])
  },
})

/**
 * Show a capture in a panel without a title bar.
 */
export const Panel = defineComponent({
  name: 'Panel',
  props: {
    state: { type: Object as PropType<AppCastState>, required: true },
    panel: { type: Object as PropType<CastPanel>, required: true },
    bounds: { type: Object as PropType<FloatBounds>, required: true },
    depth: { type: Number, required: true },
    t: { type: Function as PropType<FloatLayerProps['t']>, required: true },
    raise: { type: Function as PropType<FloatLayerProps['raise']>, required: true },
    move: { type: Function as PropType<FloatLayerProps['move']>, required: true },
    resize: { type: Function as PropType<FloatLayerProps['resize']>, required: true },
    dismiss: { type: Function as PropType<FloatLayerProps['dismiss']>, required: true },
    retry: { type: Function as PropType<FloatLayerProps['retry']>, required: true },
    openPermissions: { type: Function as PropType<FloatLayerProps['openPermissions']>, required: true },
    attach: { type: Function as PropType<FloatLayerProps['attach']>, required: true },
    reducedMotion: { type: Function as PropType<FloatLayerProps['reducedMotion']>, required: true },
  },
  setup(props) {
    let gesture: Gesture | undefined
    const preview = ref<FloatRect>()
    const returning = ref(false)

    const ongoing = (event: PointerEvent): Gesture | undefined =>
      gesture?.pointerId === event.pointerId ? gesture : undefined

    const press = (corner: FloatCorner | undefined) => (event: PointerEvent): void => {
      if (event.button !== 0 || (event.target instanceof Element && event.target.closest('button'))) return
      const rest = drawnRect(props.panel.rect, props.panel.ratio, props.bounds)
      gesture = {
        pointerId: event.pointerId,
        corner,
        x: event.clientX,
        y: event.clientY,
        start: rest,
        bounds: props.bounds,
        resist: !props.reducedMotion(),
      }
      returning.value = false
      capture(event.currentTarget as HTMLElement, event.pointerId)
    }

    const follow = (event: PointerEvent): void => {
      const active = ongoing(event)
      if (active !== undefined) preview.value = frameOf(active, event.clientX, event.clientY, props.panel.ratio).drawn
    }

    const release = (event: PointerEvent): void => {
      const active = ongoing(event)
      if (active === undefined) return
      gesture = undefined
      preview.value = undefined
      const { drawn, kept } = frameOf(active, event.clientX, event.clientY, props.panel.ratio)
      if (!sameRect(kept, active.start)) {
        if (active.corner === undefined) props.move(props.state.id, kept.x, kept.y)
        else props.resize(props.state.id, kept)
      }
      returning.value = !sameRect(drawn, kept)
    }

    const cancel = (event: PointerEvent): void => {
      if (ongoing(event) === undefined) return
      gesture = undefined
      preview.value = undefined
    }

    return () => {
      const rest = drawnRect(props.panel.rect, props.panel.ratio, props.bounds)
      const rect = preview.value ?? rest
      const label = [props.state.window?.appName, props.state.window?.title].filter(Boolean).join(' · ') || props.t('title')

      return h(
        'section',
        {
          class: css.panel,
          'aria-label': label,
          'aria-busy': props.state.status === 'starting',
          'data-returning': returning.value || undefined,
          style: {
            left: `${rect.x}px`,
            top: `${rect.y}px`,
            width: `${rect.width}px`,
            height: `${rect.height}px`,
            zIndex: String(props.depth),
          },
          onPointerdown: () => { props.raise(props.state.id) },
          onPointermove: follow,
          onPointerup: release,
          onPointercancel: cancel,
          onLostpointercapture: cancel,
          onTransitionend: (event: TransitionEvent) => {
            if (event.target === event.currentTarget) returning.value = false
          },
        },
        [
          h('div', { class: css.surface, onPointerdown: press(undefined) }, [
            props.state.status === 'streaming' && props.state.media !== undefined
              ? h(Screen, {
                key: props.state.media.rx,
                media: props.state.media,
                attach: props.attach,
                failure: props.t('failureDisplay'),
              })
              : null,
            props.state.status === 'starting'
              ? h(IconLoadingOutlineRegular, { class: css.spinner, size: 24 })
              : null,
            props.state.status === 'failed' && props.state.failure !== undefined
              ? h('div', { class: css.notice, role: 'alert' }, [
                h('p', { title: props.state.failure.detail }, props.t(failureKey(props.state.failure.code))),
                h('div', { class: css.actions }, [
                  props.state.failure.code === 'screen-recording-required'
                    ? h('button', { type: 'button', onClick: () => { props.openPermissions() } }, props.t('openPermissions'))
                    : null,
                  h('button', { type: 'button', onClick: () => { props.retry(props.state) } }, props.t('retry')),
                ]),
              ])
              : null,
            h('span', { class: css.caption }, [label, props.state.active ? ` · ${props.t('active')}` : null]),
          ]),
          ...CORNERS.map(corner =>
            h('div', {
              key: corner,
              class: css.corner,
              'data-corner': corner,
              onPointerdown: press(corner),
            }),
          ),
          h(
            'button',
            {
              type: 'button',
              class: css.close,
              'aria-label': props.t('close', { name: label }),
              onClick: () => { props.dismiss(props.state) },
            },
            [h(IconCloseOutlineRegular, { size: 16 })],
          ),
        ],
      )
    }
  },
})
