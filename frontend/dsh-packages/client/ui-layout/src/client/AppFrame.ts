/**
 * Three-column shell frame, registered into the built-in 'root' slot.
 */
import { defineComponent, h, onUnmounted, ref, watch, type DefineComponent, type PropType } from 'vue'
import type {
  HostObservable, InjectFace, PropsLocale, PropsRenderSlots, PropsRuntime, PropsStore,
} from '@deepseek-ai/dsh-client-ui-slots/client'
import { CENTER_MIN, clampWidth, computeColumns, RIGHTBAR_DEFAULT_RATIO, RIGHTBAR_MAX_RATIO, RIGHTBAR_MIN, SIDEBAR_AUTO_COLLAPSE, SIDEBAR_COLLAPSED, SIDEBAR_DEFAULT, SIDEBAR_DRAWER_BREAKPOINT } from './columns.ts'
import { DocumentTitle } from './DocumentTitle.ts'
import type { createLayoutStore } from './stores.ts'
import { asRef } from './vue-hook.ts'
import css from './AppFrame.module.css'

/** Browser posture and sidebar occupancy supplied by the root registration. */
export interface AppFrameInjected {
  hooks: {
    foldedLandscape: HostObservable<boolean>
    /** Whether a plugin occupies the `sidebar` slot; an unoccupied frame reserves no sidebar column. */
    sidebarOccupied: HostObservable<boolean>
  }
}

/** Full composed props: runtime, child slots, store, locale, and injected posture. */
export type AppFrameProps =
  & PropsRuntime<'root'>
  & PropsRenderSlots<'sidebar' | 'main' | 'rightbar' | 'shell.bottom' | 'shell.overlay' | 'shell.leading'>
  & PropsStore<ReturnType<typeof createLayoutStore>>
  & PropsLocale<'common'>
  & InjectFace<AppFrameInjected>

function inertProps(inert: boolean): { inert?: true } {
  return inert ? { inert: true } : {}
}

/** Subscribe to the main key without subscribing the column frame to each panel id. */
const MainPanel = defineComponent({
  name: 'MainPanel',
  props: {
    usePanelInfo: { type: Function as PropType<PropsRuntime<'root'>['usePanelInfo']>, required: true },
    renderSlot: { type: Function as PropType<PropsRenderSlots<'main'>['renderSlot']>, required: true },
  },
  setup(props) {
    const panelIdRef = asRef(props.usePanelInfo(info => info.activePanelId))
    return () => {
      const panelId = panelIdRef.value
      return h('div', {
        class: css.mainPanel,
        'data-global-panel': panelId !== null ? '' : undefined,
      }, [
        props.renderSlot('main', {}, { entryKey: panelId ?? 'conversation' }),
      ])
    }
  },
})

const DragHandle = defineComponent({
  name: 'DragHandle',
  props: {
    side: { type: String as PropType<'sidebar' | 'rightbar'>, required: true },
    left: { type: Number, required: true },
    onStart: { type: Function as PropType<() => void>, required: true },
    onDrag: { type: Function as PropType<(dx: number) => void>, required: true },
    onEnd: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    const dragging = ref(false)
    let origin = 0
    let latest = 0
    let moved = false
    let frame: number | null = null
    let capture: { element: HTMLDivElement; id: number } | null = null

    const endDrag = (): void => {
      const active = capture
      if (active === null) return
      capture = null
      if (frame !== null) { cancelAnimationFrame(frame); frame = null }
      if (typeof active.element.hasPointerCapture === 'function' && active.element.hasPointerCapture(active.id)) {
        active.element.releasePointerCapture(active.id)
      }
      dragging.value = false
      props.onEnd()
    }

    onUnmounted(endDrag)

    const onPointerDown = (e: PointerEvent): void => {
      if (e.button !== 0 || capture !== null) return
      e.preventDefault()
      const el = e.currentTarget as HTMLDivElement
      if (typeof el.setPointerCapture === 'function') el.setPointerCapture(e.pointerId)
      capture = { element: el, id: e.pointerId }
      origin = e.clientX
      latest = e.clientX
      moved = false
      props.onStart()
      dragging.value = true
    }

    const onPointerMove = (e: PointerEvent): void => {
      if (capture?.id !== e.pointerId) return
      latest = e.clientX
      if (e.clientX !== origin) moved = true
      if (!moved) return
      frame ??= requestAnimationFrame(() => {
        frame = null
        props.onDrag(latest - origin)
      })
    }

    const onPointerUp = (e: PointerEvent): void => {
      if (capture?.id !== e.pointerId) return
      if (moved || e.clientX !== origin) props.onDrag(e.clientX - origin)
      endDrag()
    }

    const onPointerCancel = (e: PointerEvent): void => {
      if (capture?.id === e.pointerId) endDrag()
    }

    return () => h('div', {
      class: css.handle,
      style: { left: `${props.left}px` },
      'data-side': props.side,
      'data-dragging': dragging.value ? '' : undefined,
      onPointerdown: onPointerDown,
      onPointermove: onPointerMove,
      onPointerup: onPointerUp,
      onPointercancel: onPointerCancel,
      onLostpointercapture: onPointerCancel,
    })
  },
})

/** The three-column frame (see module doc). */
export const AppFrame: DefineComponent<AppFrameProps> = defineComponent((props: AppFrameProps) => {
  const layoutInfoRef = asRef(props.useStore(state => state.layoutInfo))
  const foldedLandscapeRef = asRef(props.useFoldedLandscape(matches => matches))
  const sidebarOccupiedRef = asRef(props.useSidebarOccupied(occupied => occupied))

  const frameRef = ref<HTMLDivElement | null>(null)
  const dragging = ref(false)
  const animating = ref(0)

  let sidebarBase = 0
  let rightbarBase = 0
  let currentSidebar = 0
  let currentRightbar = 0
  let previousToggle: string | undefined
  let previousViewport: number | undefined
  let sidebarTransition = { drawer: false, collapsed: true, instant: true }

  watch(
    () => frameRef.value,
    (el, _prev, onCleanup) => {
      if (el === null) return
      let raf: number | null = null
      let disposed = false
      const measure = () => {
        const width = el.getBoundingClientRect().width
        if (width > 0) props.actions.setViewportWidth(width)
      }
      measure()
      if (typeof ResizeObserver === 'undefined') return
      const observer = new ResizeObserver(() => {
        if (disposed) return
        raf ??= requestAnimationFrame(() => {
          raf = null
          measure()
        })
      })
      observer.observe(el)
      onCleanup(() => {
        disposed = true
        observer.disconnect()
        if (raf !== null) cancelAnimationFrame(raf)
      })
    },
    { flush: 'post', immediate: true },
  )

  watch(
    () => {
      const layoutInfo = layoutInfoRef.value
      const viewport = layoutInfo.viewportWidth
      const foldedLandscape = foldedLandscapeRef.value
      const sidebarOccupied = sidebarOccupiedRef.value
      const narrow = viewport < SIDEBAR_AUTO_COLLAPSE
      const centeredSidebar = foldedLandscape && viewport >= SIDEBAR_DRAWER_BREAKPOINT
      const sidebarCollapsed = !sidebarOccupied || (narrow ? !layoutInfo.narrowExpanded : layoutInfo.sidebar === 0)
      return [`${sidebarCollapsed}:${layoutInfo.rightbarTrack}:${centeredSidebar}`, viewport] as const
    },
    ([trackToggle, viewport]) => {
      const viewportChanged = previousViewport !== undefined && previousViewport !== viewport
      previousViewport = viewport
      if (viewportChanged) {
        previousToggle = trackToggle
        animating.value = 0
        return
      }
      if (previousToggle === undefined) {
        previousToggle = trackToggle
        return
      }
      if (previousToggle === trackToggle) return
      previousToggle = trackToggle
      animating.value += 1
    },
    { flush: 'post', immediate: true },
  )

  watch(
    () => [animating.value, frameRef.value] as const,
    ([token, frame], _prev, onCleanup) => {
      if (token === 0 || frame === null) return
      const settle = () => { animating.value = 0 }
      const onTransitionEnd = (event: TransitionEvent) => {
        if (event.target === frame && event.propertyName === 'grid-template-columns') settle()
      }
      frame.addEventListener('transitionend', onTransitionEnd)
      const timer = setTimeout(settle, 600)
      onCleanup(() => {
        frame.removeEventListener('transitionend', onTransitionEnd)
        clearTimeout(timer)
      })
    },
    { immediate: true },
  )

  const onDragEnd = () => { dragging.value = false }
  const onSidebarStart = () => { sidebarBase = currentSidebar; dragging.value = true }
  const onSidebarDrag = (dx: number) => { props.actions.setSidebar(sidebarBase + dx) }
  const onRightbarStart = () => { rightbarBase = currentRightbar; dragging.value = true }
  const onRightbarDrag = (dx: number) => { props.actions.setRightbar(rightbarBase - dx) }

  return () => {
    const layoutInfo = layoutInfoRef.value
    const viewport = layoutInfo.viewportWidth
    const foldedLandscape = foldedLandscapeRef.value
    const sidebarOccupied = sidebarOccupiedRef.value

    const narrow = viewport < SIDEBAR_AUTO_COLLAPSE
    const windowsTitlebar = document.documentElement.hasAttribute('data-windows-titlebar')
    const drawer = sidebarOccupied && viewport < SIDEBAR_DRAWER_BREAKPOINT && !windowsTitlebar
    const centeredSidebar = foldedLandscape && viewport >= SIDEBAR_DRAWER_BREAKPOINT
    const sidebarCollapsed = !sidebarOccupied || (narrow ? !layoutInfo.narrowExpanded : layoutInfo.sidebar === 0)
    const drawerOpen = drawer && !sidebarCollapsed

    if (sidebarTransition.drawer !== drawer || sidebarTransition.collapsed !== sidebarCollapsed) {
      sidebarTransition = {
        drawer,
        collapsed: sidebarCollapsed,
        instant: drawer && sidebarCollapsed && sidebarTransition.collapsed,
      }
    }

    const sidebarPreference = sidebarCollapsed
      ? 0
      : layoutInfo.sidebar === 0 ? SIDEBAR_DEFAULT : layoutInfo.sidebar
    const rightbarPreference = layoutInfo.rightbar ?? viewport * RIGHTBAR_DEFAULT_RATIO
    const darwin = document.documentElement.dataset.platform === 'darwin'
    const collapsedWidth = !sidebarOccupied || drawer || darwin || windowsTitlebar ? 0 : SIDEBAR_COLLAPSED

    const normal = computeColumns(
      viewport, !layoutInfo.rightbarShown && narrow ? 0 : sidebarPreference, rightbarPreference, collapsedWidth, centeredSidebar,
    )
    const cols = computeColumns(
      viewport, drawer ? 0 : sidebarPreference, layoutInfo.rightbarTrack ? rightbarPreference : 0, collapsedWidth, centeredSidebar,
    )
    currentSidebar = cols.sidebar
    currentRightbar = normal.rightbar

    const productTitle = process.env.DSH_CLIENT_TITLE ?? props.t('brand.localBuild')
    const rightbarMax = cols.rightbar === 0 ? 0 : clampWidth(rightbarPreference, RIGHTBAR_MIN, viewport * RIGHTBAR_MAX_RATIO)
    const sidebarWidth = drawer
      ? Math.min(layoutInfo.sidebar || SIDEBAR_DEFAULT, Math.max(0, viewport - 48))
      : cols.sidebar
    const animateTracks = animating.value > 0
    const sidebarAnimating = animateTracks && !dragging.value
    const leadingMounted = drawer || (darwin && sidebarCollapsed)

    return h('div', {
      ref: frameRef,
      class: css.frame,
      style: {
        gridTemplateColumns:
          `${cols.sidebar}px minmax(${cols.rightbar === 0 ? 0 : CENTER_MIN}px, 1fr) minmax(0px, ${rightbarMax}px)`,
      },
      'data-sidebar-collapsed': sidebarCollapsed ? '' : undefined,
      'data-sidebar-drawer': drawer ? '' : undefined,
      'data-sidebar-instant': drawer && sidebarCollapsed && sidebarTransition.instant ? '' : undefined,
      'data-rightbar-collapsed': cols.rightbar === 0 ? '' : undefined,
      'data-rightbar-fullscreen': layoutInfo.rightbarFullscreen ? '' : undefined,
      'data-rightbar-instant': layoutInfo.rightbarInstant ? '' : undefined,
      'data-dragging': dragging.value ? '' : undefined,
      'data-animating': animateTracks ? '' : undefined,
    }, [
      h(DocumentTitle, {
        productTitle,
        useSessions: props.useSessions,
        usePanelInfo: props.usePanelInfo,
      }),
      drawer
        ? h('div', {
          class: css.drawerMask,
          'data-sidebar-mask': '',
          'aria-hidden': 'true',
          onClick: drawerOpen ? () => { props.actions.toggleSidebar() } : undefined,
        })
        : null,
      h('div', {
        ...(windowsTitlebar && sidebarCollapsed
          ? {
              ref: (column: unknown) => {
                document.documentElement.toggleAttribute('data-windows-sidebar-collapsed', column !== null)
              },
            }
          : {}),
        class: css.sidebarCol,
        style: drawer ? { width: `${sidebarWidth}px` } : undefined,
        ...inertProps(drawer && sidebarCollapsed),
      }, [
        props.renderSlot('sidebar', {
          collapsed: sidebarCollapsed,
          width: sidebarWidth,
          drawer,
          animating: sidebarAnimating,
        }),
      ]),
      h('div', { class: css.centerCol, ...inertProps(drawerOpen) }, [
        h(MainPanel, { usePanelInfo: props.usePanelInfo, renderSlot: props.renderSlot }),
      ]),
      h('div', {
        class: css.rightbarCol,
        'data-rightbar-col': '',
        style: windowsTitlebar ? { '--dsh-windows-sidebar-width': `${cols.sidebar}px` } : undefined,
        ...inertProps(drawerOpen),
      }, [
        props.renderSlot('rightbar', {
          width: normal.rightbar,
          viewportWidth: viewport,
          canShow: normal.rightbar > 0,
        }),
      ]),
      h('div', { class: css.bottomRow, 'data-shell-bottom': '', ...inertProps(drawerOpen) }, [
        props.renderSlot('shell.bottom', {}),
      ]),
      h('div', { class: css.overlayLayer, 'data-shell-overlay': '' }, [
        props.renderSlot('shell.overlay', {}),
      ]),
      leadingMounted
        ? h('div', { class: css.leadingSeat, 'data-shell-leading': '', ...inertProps(drawerOpen) }, [
          props.renderSlot('shell.leading', {}),
        ])
        : null,
      !drawer && !centeredSidebar && !sidebarCollapsed
        ? h(DragHandle, {
          side: 'sidebar',
          left: cols.sidebar,
          onStart: onSidebarStart,
          onDrag: onSidebarDrag,
          onEnd: onDragEnd,
        })
        : null,
      layoutInfo.rightbarShown && !layoutInfo.rightbarFullscreen && normal.rightbar > 0
        ? h(DragHandle, {
          side: 'rightbar',
          left: viewport - normal.rightbar,
          onStart: onRightbarStart,
          onDrag: onRightbarDrag,
          onEnd: onDragEnd,
        })
        : null,
    ])
  }
}, {
  name: 'AppFrame',
  props: ['useStore', 'useSessions', 'usePanelInfo', 'useFoldedLandscape', 'useSidebarOccupied', 'actions', 'renderSlot', 't'],
}) as unknown as DefineComponent<AppFrameProps>
