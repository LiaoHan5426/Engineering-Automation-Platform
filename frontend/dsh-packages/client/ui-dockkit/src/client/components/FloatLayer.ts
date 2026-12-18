/**
 * The floating layer: one overlay panel per floating pane, bottom-to-top in the model's z order.
 */
import { defineComponent, h, onMounted, onUnmounted, ref, type CSSProperties, type DefineComponent, type PropType } from 'vue'
import clsx from 'clsx'
import { IconCloseOutlineRegular, IconPanelLeftOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { DockIntents, DockLabels, TabRenderer } from '../contract/adapter.ts'
import type { FloatRect, LayoutState, PaneId, TabId, TabRecord } from '../contract/types.ts'
import { FLOAT_MIN_SIZE } from '../engine/constraints.ts'
import {
  boundedResize, FLOAT_RESISTANCE, legalFloatRect, movedRect, resistedRect, resizedRect, unresistedRect, type FloatBounds,
} from '../engine/geometry.ts'
import {
  launchVelocity, SPRING_DEADLINE_MS, SPRING_MAX_FRAME_MS, SPRING_MAX_VELOCITY, SPRING_STALL_MS, springSettled, stepSpring,
  type SpringAxis,
} from '../engine/spring.ts'
import { floatRect, getPane, getTab, onlyTabId } from '../engine/tree.ts'
import { useGesture } from './pointer.ts'
import { TabBody } from './TabBody.ts'
import { TabTitle } from './TabTitle.ts'
import css from './dockkit.module.css'

export interface FloatLayerProps {
  readonly state: LayoutState
  readonly intents: DockIntents
  readonly labels: DockLabels
  readonly renderTab: TabRenderer
  readonly canCloseTab?: ((tabId: TabId) => boolean) | undefined
  readonly renderTabTitle?: TabRenderer | undefined
}

interface FloatDrag {
  readonly mode: 'move' | 'resize'
  readonly originX: number
  readonly originY: number
  readonly rect: FloatRect
}

function draggedRect(drag: FloatDrag, x: number, y: number): FloatRect {
  const dx = x - drag.originX
  const dy = y - drag.originY
  return drag.mode === 'move'
    ? movedRect(drag.rect, dx, dy)
    : resizedRect(drag.rect, dx, dy, FLOAT_MIN_SIZE)
}

function sameRect(a: FloatRect, b: FloatRect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

function raised(state: LayoutState, paneId: PaneId): boolean {
  return state.activePaneId === paneId && state.floats.at(-1) === paneId
}

function floatBounds(): FloatBounds {
  const root = document.documentElement
  const windows = root.hasAttribute('data-windows-titlebar')
  const caption = windows && !root.hasAttribute('data-fullscreen')
    ? Number.parseFloat(root.style.getPropertyValue('--dsh-windows-titlebar-height')) : 0
  return { top: windows ? (Number.isFinite(caption) ? caption : 0) + 20 : 0, width: window.innerWidth, height: window.innerHeight }
}

function reducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

const VELOCITY_WINDOW_MS = 100

interface DrawnSample {
  readonly t: number
  readonly x: number
  readonly y: number
}

function sampleDrawn(samples: DrawnSample[], t: number, rect: FloatRect): void {
  samples.push({ t, x: rect.x, y: rect.y })
  while (t - (samples[0] as DrawnSample).t > VELOCITY_WINDOW_MS) samples.shift()
}

function releaseVelocity(samples: readonly DrawnSample[]): { readonly x: number; readonly y: number } {
  const first = samples[0] as DrawnSample
  const last = samples[samples.length - 1] as DrawnSample
  if (last.t === first.t) return { x: 0, y: 0 }
  const rate = (travel: number): number =>
    Math.max(-SPRING_MAX_VELOCITY, Math.min(SPRING_MAX_VELOCITY, travel / (last.t - first.t) * 1000))
  return { x: rate(last.x - first.x), y: rate(last.y - first.y) }
}

interface Settling {
  readonly paneId: PaneId
  readonly target: FloatRect
  readonly started: number
  x: SpringAxis
  y: SpringAxis
  last: number
  frame: number
}

export function floatStyle(rect: FloatRect, lifted: boolean): CSSProperties {
  if (lifted) return { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` }
  return {
    '--dsh-dockkit-float-x': `${rect.x}px`,
    '--dsh-dockkit-float-y': `${rect.y}px`,
    '--dsh-dockkit-float-width': `${rect.width}px`,
    '--dsh-dockkit-float-height': `${rect.height}px`,
  } as CSSProperties
}

export function useFloatGestures(getState: () => LayoutState, intents: DockIntents) {
  const preview = ref<{ paneId: PaneId; rect: FloatRect } | undefined>(undefined)
  const bounds = ref(floatBounds())
  let area = bounds.value
  let settling: Settling | undefined
  const begin = useGesture(() => { preview.value = undefined })

  const cancelSettling = (): boolean => {
    if (settling === undefined) return false
    cancelAnimationFrame(settling.frame)
    settling = undefined
    return true
  }

  const onResize = (): void => {
    if (cancelSettling()) preview.value = undefined
    area = floatBounds()
    bounds.value = area
  }

  onMounted(() => {
    window.addEventListener('resize', onResize)
  })
  onUnmounted(() => {
    window.removeEventListener('resize', onResize)
    cancelSettling()
  })

  const frame = (): void => {
    const running = settling as Settling
    const now = performance.now()
    const gap = now - running.last
    running.last = now
    const layout = getState()
    const recorded = layout.floats.includes(running.paneId)
      && sameRect(legalFloatRect(floatRect(getPane(layout, running.paneId)), area), running.target)
    if (recorded && gap <= SPRING_STALL_MS && now - running.started < SPRING_DEADLINE_MS) {
      const dt = Math.min(gap, SPRING_MAX_FRAME_MS) / 1000
      running.x = stepSpring(running.x, running.target.x, dt)
      running.y = stepSpring(running.y, running.target.y, dt)
      if (!springSettled(running.x, running.target.x) || !springSettled(running.y, running.target.y)) {
        preview.value = { paneId: running.paneId, rect: { ...running.target, x: running.x.position, y: running.y.position } }
        running.frame = requestAnimationFrame(frame)
        return
      }
    }
    settling = undefined
    preview.value = undefined
  }

  const settle = (paneId: PaneId, from: FloatRect, target: FloatRect, velocity: { x: number; y: number }): void => {
    const axis = (position: number, goal: number, speed: number): SpringAxis =>
      ({ position, velocity: launchVelocity(position, goal, speed, FLOAT_RESISTANCE) })
    const now = performance.now()
    settling = {
      paneId, target, started: now, last: now,
      x: axis(from.x, target.x, velocity.x), y: axis(from.y, target.y, velocity.y),
      frame: requestAnimationFrame(frame),
    }
    preview.value = { paneId, rect: from }
  }

  const raise = (paneId: PaneId): void => {
    if (raised(getState(), paneId)) return
    intents.focusPane(paneId)
  }

  const rectOf = (paneId: PaneId, stored: FloatRect): FloatRect =>
    preview.value?.paneId === paneId ? preview.value.rect : legalFloatRect(stored, bounds.value)

  const drag = (mode: 'move' | 'resize', paneId: PaneId, event: PointerEvent): void => {
    event.stopPropagation()
    const currentPreview = preview.value
    const drawn = settling?.paneId === paneId && currentPreview?.paneId === paneId ? currentPreview.rect : undefined
    if (cancelSettling() && drawn === undefined) preview.value = undefined
    area = floatBounds()
    const reduce = reducedMotion()
    const shown = drawn ?? legalFloatRect(floatRect(getPane(getState(), paneId)), area)
    const rect = mode === 'move' && !reduce ? unresistedRect(shown, area) : shown
    const start: FloatDrag = { mode, originX: event.clientX, originY: event.clientY, rect }
    const reached = (x: number, y: number): { readonly drawn: FloatRect; readonly legal: FloatRect } => {
      const desired = draggedRect(start, x, y)
      if (mode === 'resize') {
        const resized = boundedResize(desired, area, FLOAT_MIN_SIZE)
        const legal = legalFloatRect(resized, area)
        return { drawn: reduce ? legal : resized, legal }
      }
      const legal = legalFloatRect(desired, area)
      return { drawn: reduce ? legal : resistedRect(desired, area), legal }
    }
    const pressed = reached(event.clientX, event.clientY)
    const samples: DrawnSample[] = []
    sampleDrawn(samples, performance.now(), pressed.drawn)
    begin(event.currentTarget as HTMLElement, event.pointerId, {
      move: (moved) => {
        const { drawn: nextDrawn } = reached(moved.clientX, moved.clientY)
        sampleDrawn(samples, performance.now(), nextDrawn)
        preview.value = { paneId, rect: nextDrawn }
      },
      up: (released) => {
        const { drawn: nextDrawn, legal } = reached(released.clientX, released.clientY)
        sampleDrawn(samples, performance.now(), nextDrawn)
        if (sameRect(legal, pressed.legal)) raise(paneId)
        else if (mode === 'move') intents.moveFloat(paneId, legal.x, legal.y)
        else intents.resizeFloat(paneId, legal)
        if (!sameRect(nextDrawn, legal)) settle(paneId, nextDrawn, legal, releaseVelocity(samples))
      },
    })
  }

  return { preview, raise, drag, rectOf }
}

export const FloatHeader = defineComponent({
  name: 'FloatHeader',
  props: {
    paneId: { type: String as unknown as PropType<PaneId>, required: true },
    tab: { type: Object as PropType<TabRecord>, required: true },
    labels: { type: Object as PropType<DockLabels>, required: true },
    intents: { type: Object as PropType<DockIntents>, required: true },
    renderTabTitle: { type: Function as PropType<TabRenderer | undefined>, default: undefined },
    canCloseTab: { type: Function as PropType<((id: TabId) => boolean) | undefined>, default: undefined },
    drag: { type: Function as PropType<ReturnType<typeof useFloatGestures>['drag']>, required: true },
  },
  setup(props) {
    return () => h('header', {
      class: clsx(css.tabStrip, css.floatHeader),
      'data-dockkit-float-grip': props.paneId,
      onPointerdown: (event: PointerEvent) => { props.drag('move', props.paneId, event) },
    }, [
      h('div', { class: clsx(css.tab, css.floatTitle), 'data-dockkit-float-title': '' }, [
        h(TabTitle, null, () => props.renderTabTitle?.(props.tab) ?? props.tab.title),
      ]),
      h('div', { class: css.stripFill }),
      h(Tooltip, { label: props.labels.dockFloat, side: 'bottom', delayMs: 500 }, () =>
        h('button', {
          type: 'button',
          class: css.iconButton,
          'aria-label': props.labels.dockFloat,
          'data-dockkit-float-dock': props.paneId,
          onPointerdown: (event: PointerEvent) => { event.stopPropagation() },
          onClick: () => { props.intents.unfloatPane(props.paneId) },
        }, [h(IconPanelLeftOutlineRegular, { class: css.dockGlyph })])),
      (props.canCloseTab?.(props.tab.id) ?? true)
        ? h(Tooltip, {
          label: props.labels.closeTab,
          ...(props.labels.closeTabKeys === undefined ? {} : { shortcutKeys: props.labels.closeTabKeys }),
          side: 'bottom',
          delayMs: 500,
        }, () =>
          h('button', {
            type: 'button',
            class: css.iconButton,
            'aria-label': props.labels.closeTab,
            'data-dockkit-float-close': props.paneId,
            onPointerdown: (event: PointerEvent) => { event.stopPropagation() },
            onClick: () => { props.intents.closeTab(props.tab.id) },
          }, [h(IconCloseOutlineRegular)]))
        : null,
    ])
  },
})

export const FloatLayer: DefineComponent<FloatLayerProps> = defineComponent({
  name: 'FloatLayer',
  props: {
    state: { type: Object as PropType<LayoutState>, required: true },
    intents: { type: Object as PropType<DockIntents>, required: true },
    labels: { type: Object as PropType<DockLabels>, required: true },
    renderTab: { type: Function as PropType<TabRenderer>, required: true },
    canCloseTab: { type: Function as PropType<((tabId: TabId) => boolean) | undefined>, default: undefined },
    renderTabTitle: { type: Function as PropType<TabRenderer | undefined>, default: undefined },
  },
  setup(props) {
    const { preview, raise, drag, rectOf } = useFloatGestures(() => props.state, props.intents)

    return () => props.state.floats.map((paneId, depth) => {
      const pane = getPane(props.state, paneId)
      const tab = getTab(props.state, onlyTabId(pane))
      const currentPreview = preview.value
      const lifted = currentPreview?.paneId === paneId ? currentPreview.rect : undefined
      const live = rectOf(paneId, floatRect(pane))
      return h('div', {
        key: paneId,
        class: css.float,
        'data-dockkit-float': paneId,
        tabindex: -1,
        'data-dockkit-float-active': props.state.activePaneId === paneId ? '' : undefined,
        style: {
          ...floatStyle(live, lifted !== undefined),
          zIndex: lifted === undefined ? depth + 1 : props.state.floats.length + 1,
        },
        onPointerdown: () => { raise(paneId) },
      }, [
        h(FloatHeader, {
          paneId,
          tab,
          labels: props.labels,
          intents: props.intents,
          renderTabTitle: props.renderTabTitle,
          canCloseTab: props.canCloseTab,
          drag,
        }),
        h('div', { class: css.floatBody }, [h(TabBody, { tab, renderTab: props.renderTab })]),
        h('div', {
          class: css.floatResize,
          'data-dockkit-float-resize': paneId,
          onPointerdown: (event: PointerEvent) => { drag('resize', paneId, event) },
        }),
      ])
    })
  },
}) as unknown as DefineComponent<FloatLayerProps>
