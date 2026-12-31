/** Shared zoom viewport, gesture handling, anchoring, and fit-width measurement. */
import { computed, defineComponent, h, onMounted, shallowRef, ref, watch, onScopeDispose, type VNodeChild } from 'vue'
import { DOCUMENT_ZOOM, ZoomControls, type ZoomControlsHandle } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { FIT_WIDTH, type ZoomLabels, type ZoomPreference } from './types.ts'
import css from './ZoomViewport.module.css'

const PINCH_SETTLE_DELAY_MS = 120
const CONTROLS_HIDE_DELAY_MS = 420
const CONTROLS_REVEAL_HEIGHT_PX = 72

export interface ZoomOrigin {
  readonly clientX: number
  readonly clientY: number
}

export interface ZoomApplyOptions {
  readonly origin?: ZoomOrigin
  readonly autoFit?: boolean
}

interface PointerAnchor extends ZoomOrigin {
  readonly surface: HTMLElement
  readonly x: number
  readonly y: number
}

function pointerAnchor(clientX: number, clientY: number): PointerAnchor | undefined {
  const lookup: unknown = Reflect.get(document, 'elementFromPoint')
  if (typeof lookup !== 'function') return undefined
  const hit: unknown = Reflect.apply(lookup, document, [clientX, clientY])
  const surface = hit instanceof Element ? hit.closest<HTMLElement>('[data-document-zoom-surface]') : null
  if (surface === null) return undefined
  const bounds = surface.getBoundingClientRect()
  return { surface, x: clientX - bounds.left, y: clientY - bounds.top, clientX, clientY }
}

/** @returns an actual-size scale that only shrinks content wider than the viewport. */
export function fitWidthZoom(viewportWidth: number, intrinsicWidth: number | undefined, horizontalInset = 0): number {
  if (intrinsicWidth === undefined || intrinsicWidth <= 0) return 1
  return Math.min(1, Math.max(1, viewportWidth - horizontalInset) / intrinsicWidth)
}

/** Shared viewport inputs for renderer-owned content and tab state. */
export interface ZoomViewportProps {
  readonly preference: ZoomPreference
  readonly intrinsicWidth: number | undefined
  readonly horizontalInset?: number
  readonly labels: ZoomLabels
  readonly signal: AbortSignal
  readonly scrollportRef?: (element: HTMLElement | null) => void
  readonly applyZoom?: (zoom: number, options?: ZoomApplyOptions) => void
  readonly onPreference: (preference: ZoomPreference) => void
  /** Resolved scale after a gesture settles or fit-width measurement changes. */
  readonly onRenderZoom?: (zoom: number) => void
  readonly children: VNodeChild
}

/**
 * Keep zoom controls and trackpad gestures independent from document rendering.
 * @param props - renderer content, intrinsic width, tab preference, and localized labels.
 * @returns the owned scrollport and floating zoom controls.
 */
export const ZoomViewport = defineComponent((props: ZoomViewportProps) => {
  const viewportWidth = ref(0)
  const controlsVisible = ref(false)
  const fitZoom = computed(() => fitWidthZoom(viewportWidth.value, props.intrinsicWidth, props.horizontalInset))
  const zoom = computed(() => props.preference.kind === 'fit-width' ? fitZoom.value : props.preference.scale)
  const zoomRef = { value: zoom.value }
  const modeRef = { value: props.preference.kind }
  const frame = shallowRef<HTMLElement | null>(null)
  const scrollport = shallowRef<HTMLDivElement | null>(null)
  const controls = shallowRef<ZoomControlsHandle | null>(null)
  const pinchTimer = { value: undefined as ReturnType<typeof setTimeout> | undefined }
  let pinchTarget: number | undefined
  const controlsHideTimer = { value: undefined as ReturnType<typeof setTimeout> | undefined }
  const pointerInRevealZone = { value: false }
  const controlsActive = { value: false }
  const clearControlsHide = ((): void => {
    clearTimeout(controlsHideTimer.value)
    controlsHideTimer.value = undefined
  })
  const showControls = ((): void => {
    clearControlsHide()
    controlsVisible.value = true
  })
  const scheduleControlsHide = ((): void => {
    clearControlsHide()
    if (pointerInRevealZone.value || controlsActive.value || pinchTimer.value !== undefined) return
    controlsHideTimer.value = setTimeout(() => {
      controlsHideTimer.value = undefined
      controlsVisible.value = false
    }, CONTROLS_HIDE_DELAY_MS)
  })
  const handleControlsActive = ((active: boolean): void => {
    controlsActive.value = active
    if (active) showControls()
    else scheduleControlsHide()
  })
  const handlePointerMove = ((event: PointerEvent): void => {
    const inRevealZone = event.pointerType === 'mouse'
      && event.currentTarget instanceof HTMLElement
      && event.clientY >= event.currentTarget.getBoundingClientRect().bottom - CONTROLS_REVEAL_HEIGHT_PX
    pointerInRevealZone.value = inRevealZone
    if (inRevealZone) showControls()
    else scheduleControlsHide()
  })
  const handlePointerLeave = ((): void => {
    pointerInRevealZone.value = false
    scheduleControlsHide()
  })
  const attachFrame = ((node: HTMLElement | null): void => {
    frame.value = node
    if (!props.applyZoom) node?.style.setProperty('--document-zoom', String(zoomRef.value))
  })
  const attachScrollport = ((node: HTMLDivElement | null): void => {
    if (scrollport.value === node) return
    scrollport.value = node
    props.scrollportRef?.(node)
  })
  watch(() => props.scrollportRef, (next, previous) => {
    previous?.(null)
    next?.(scrollport.value)
  }, { flush: 'post' })
  const display = (next: number, mode: ZoomPreference['kind'], origin?: ZoomOrigin): void => {
    zoomRef.value = next
    modeRef.value = mode
    frame.value?.setAttribute('data-document-zoom-mode', mode)
    controls.value?.showZoom(next)
    if (props.applyZoom) props.applyZoom(next, origin ? { origin } : { autoFit: mode === 'fit-width' })
    else frame.value?.style.setProperty('--document-zoom', String(next))
  }
  const showZoom = ((next: number, origin?: ZoomOrigin): number => {
    const node = scrollport.value as HTMLDivElement
    const previous = zoomRef.value
    if (props.applyZoom && origin) next = Math.round(next * 100) / 100
    else next = Math.min(DOCUMENT_ZOOM.maximum, Math.max(DOCUMENT_ZOOM.minimum, next))
    if (next === previous) return previous
    if (props.applyZoom) {
      display(next, 'fixed', origin)
      return next
    }
    const { clientX, clientY } = origin ?? {}
    const bounds = node.getBoundingClientRect()
    const x = clientX === undefined ? node.clientWidth / 2 : clientX - bounds.left
    const y = clientY === undefined ? node.clientHeight / 2 : clientY - bounds.top
    const anchor = pointerAnchor(bounds.left + x, bounds.top + y)
    const previousScrollLeft = node.scrollLeft
    const previousScrollTop = node.scrollTop
    const ratio = next / previous
    display(next, 'fixed')
    if (anchor === undefined) {
      node.scrollLeft = (previousScrollLeft + x) * ratio - x
      node.scrollTop = (previousScrollTop + y) * ratio - y
    } else {
      const nextBounds = anchor.surface.getBoundingClientRect()
      node.scrollLeft += nextBounds.left + anchor.x * ratio - anchor.clientX
      node.scrollTop += nextBounds.top + anchor.y * ratio - anchor.clientY
    }
    return next
  })
  const setZoom = ((next: number): void => {
    pinchTarget = undefined
    clearTimeout(pinchTimer.value)
    pinchTimer.value = undefined
    props.onPreference({ kind: 'fixed', scale: showZoom(next) })
  })
  const fitWidth = ((): void => {
    clearTimeout(pinchTimer.value)
    pinchTimer.value = undefined
    pinchTarget = undefined
    if (!props.applyZoom) display(fitZoom.value, 'fit-width')
    props.onPreference(FIT_WIDTH)
  })

  onMounted(() => {
    const node = scrollport.value as HTMLDivElement
    const measure = (): void => { viewportWidth.value = node.clientWidth }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    onScopeDispose(() => { observer.disconnect() })
  })
  const measurable = computed(() => !props.applyZoom || viewportWidth.value > 0)
  watch([zoom, measurable, () => props.preference.kind, () => props.applyZoom, () => props.onRenderZoom, frame, controls], () => {
    if (!measurable.value || pinchTimer.value !== undefined || props.signal.aborted) return
    display(zoom.value, props.preference.kind)
    props.onRenderZoom?.(zoom.value)
  }, { flush: 'post', immediate: true })
  watch([scrollport, () => props.signal], (_, _previous, onCleanup) => {
    const node = scrollport.value
    if (node === null) return
    const signal = props.signal
    const clearPendingPinch = (): void => {
      pinchTarget = undefined
      clearTimeout(pinchTimer.value)
      pinchTimer.value = undefined
      clearControlsHide()
    }
    const wheel = (event: WheelEvent): void => {
      if (!event.ctrlKey || signal.aborted) return
      event.preventDefault()
      showControls()
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? node.clientHeight : 1
      const delta = Math.max(-40, Math.min(40, event.deltaY * unit))
      const base = pinchTarget ?? zoomRef.value
      if (props.applyZoom && delta > 0 && base <= DOCUMENT_ZOOM.minimum) {
        scheduleControlsHide()
        return
      }
      // PDF.js clamps gesture scales at 10%. Keep fractional deltas until the gesture settles.
      const minimum = props.applyZoom ? Math.min(DOCUMENT_ZOOM.minimum, Math.max(0.1, zoomRef.value)) : DOCUMENT_ZOOM.minimum
      pinchTarget = Math.min(DOCUMENT_ZOOM.maximum, Math.max(minimum, base * Math.exp(-delta * 0.01)))
      showZoom(pinchTarget, { clientX: event.clientX, clientY: event.clientY })
      clearTimeout(pinchTimer.value)
      pinchTimer.value = setTimeout(() => {
        pinchTarget = undefined
        pinchTimer.value = undefined
        props.onPreference({ kind: 'fixed', scale: zoomRef.value })
        scheduleControlsHide()
      }, PINCH_SETTLE_DELAY_MS)
    }
    node.addEventListener('wheel', wheel, { passive: false })
    signal.addEventListener('abort', clearPendingPinch, { once: true })
    onCleanup(() => {
      node.removeEventListener('wheel', wheel)
      signal.removeEventListener('abort', clearPendingPinch)
      clearPendingPinch()
    })
  }, { flush: 'post', immediate: true })

  return () => h('section', { ref: (node) => { attachFrame(node instanceof HTMLElement ? node : null) },
    class: css.frame, 'data-document-zoom-frame': '', 'data-document-zoom-mode': modeRef.value,
    style: { '--document-zoom': props.applyZoom ? undefined : zoomRef.value, '--document-zoom-reveal-height': `${String(CONTROLS_REVEAL_HEIGHT_PX)}px` },
    onPointermove: handlePointerMove, onPointerleave: handlePointerLeave }, [
    h('div', { ref: (node) => { attachScrollport(node instanceof HTMLDivElement ? node : null) },
      class: css.scrollport, 'data-document-zoom-scrollport': '' }, [props.children]),
    h('div', { class: css.revealZone, 'data-document-zoom-reveal-zone': '', 'aria-hidden': 'true' }),
    props.intrinsicWidth !== undefined && h(ZoomControls, { ref: controls, zoom: zoomRef.value,
      fit: { label: props.labels.fitWidth, selected: modeRef.value === 'fit-width', onSelect: fitWidth },
      labels: props.labels, visible: controlsVisible.value, onZoom: setZoom, onActiveChange: handleControlsActive }),
  ])
}, { name: 'ZoomViewport', inheritAttrs: false, props: ['preference','intrinsicWidth','horizontalInset','labels','signal','scrollportRef','onPreference','onRenderZoom','applyZoom','children'] })

/** Shared surface class for actual-size and fit-width layout. */
export const zoomSurfaceClass = css.surface as string
