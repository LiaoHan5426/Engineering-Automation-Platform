/**
 * The docked surface: the split tree plus the tab and divider gestures over it.
 */
import { defineComponent, h, ref, watch, type DefineComponent, type PropType, type VNodeChild } from 'vue'
import type { DockIntents, DockLabels, TabMenuExtras, TabRenderer } from '../contract/adapter.ts'
import type { LayoutState, PaneId, SplitId, TabId, TabRecord } from '../contract/types.ts'
import { clampSizes, FLOAT_DEFAULT_SIZE, MIN_PANE_FRACTION } from '../engine/constraints.ts'
import { getSplit, topRightPaneId } from '../engine/tree.ts'
import type { DropTarget, HalvesFit } from '../engine/geometry.ts'
import {
  containsPoint, dividerSizes, floatRectAt, insertionIndex, passedThreshold, zoneInRect,
} from '../engine/geometry.ts'
import { fitOf, measurePaneFits, paneElements, sameFits } from './measure.ts'
import { useGesture } from './pointer.ts'
import { PaneTree, type SizePreview } from './PaneTree.ts'
import { TabLayout, type TabRetention } from './TabLayout.ts'
import type { PaneCallbacks, SplitBlock } from './render.ts'
import css from './dockkit.module.css'

export interface DockSurfaceProps {
  readonly state: LayoutState
  readonly canSplit: boolean
  readonly hideSplitWhenBlocked?: boolean | undefined
  readonly dropZones?: 'edges' | 'horizontal' | undefined
  readonly minPaneFraction?: number | undefined
  readonly canAddTab?: ((paneId: PaneId) => boolean) | undefined
  readonly canCloseTab?: ((tabId: TabId) => boolean) | undefined
  readonly intents: DockIntents
  readonly labels: DockLabels
  readonly renderTab: TabRenderer
  readonly renderTabTitle?: TabRenderer | undefined
  readonly tabMenuOpen?: boolean | undefined
  readonly getTabTriggerProps?: ((tab: TabRecord, paneId: PaneId, handlers?: Record<string, unknown>) => Record<string, unknown>) | undefined
  readonly renderTabMenuItems?: TabMenuExtras | undefined
  readonly chrome?: VNodeChild
  readonly onRoom?: ((fits: ReadonlyMap<PaneId, HalvesFit>) => void) | undefined
}

interface DividerDrag {
  readonly splitId: SplitId
  readonly index: number
  readonly axis: 'row' | 'column'
  readonly origin: number
  readonly extent: number
  readonly sizes: readonly number[]
}

interface Preview {
  readonly draggingTabId: TabId | undefined
  readonly dropTarget: DropTarget | undefined
  readonly sizes: SizePreview | undefined
}

const NO_PREVIEW: Preview = { draggingTabId: undefined, dropTarget: undefined, sizes: undefined }
const NO_FITS: ReadonlyMap<PaneId, HalvesFit> = new Map()
const ALWAYS = (): boolean => true

function hitTest(
  root: HTMLElement,
  x: number,
  y: number,
  tabId: TabId,
  canSplit: boolean,
  fits: ReadonlyMap<PaneId, HalvesFit>,
  dropZones: 'edges' | 'horizontal',
): DropTarget | undefined {
  for (const [paneId, pane] of paneElements(root)) {
    const rect = pane.getBoundingClientRect()
    if (!containsPoint(rect, x, y)) continue
    const strip = pane.querySelector<HTMLElement>('[data-dockkit-strip]')
    if (strip !== null && containsPoint(strip.getBoundingClientRect(), x, y)) {
      const tabs = [...strip.querySelectorAll<HTMLElement>('[data-dockkit-tab]')]
      const index = insertionIndex(tabs.map(tab => tab.getBoundingClientRect()), x)
      const sourceIndex = tabs.findIndex(tab => tab.dataset.dockkitTab === tabId)
      if (sourceIndex >= 0 && (index === sourceIndex || index === sourceIndex + 1)) return undefined
      return { kind: 'strip', paneId, index }
    }
    const zone = dropZones === 'horizontal'
      ? canSplit && fitOf(fits, paneId).row
        ? x < rect.x + rect.width / 2 ? 'left' : 'right'
        : 'center'
      : zoneInRect(rect, x, y)
    if (zone !== 'center') {
      const fit = fitOf(fits, paneId)
      const room = zone === 'left' || zone === 'right' ? fit.row : fit.column
      if (!canSplit || !room) return undefined
    }
    return { kind: 'zone', paneId, zone }
  }
  return undefined
}

function draggedSizes(drag: DividerDrag, x: number, y: number, minimum: number): readonly number[] {
  const moved = (drag.axis === 'row' ? x : y) - drag.origin
  const delta = drag.extent > 0 ? moved / drag.extent : 0
  return clampSizes(dividerSizes(drag.sizes, drag.index, delta), minimum)
}

const SIZE_TOLERANCE = 1e-9

function sameSizes(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((size, index) => {
    const other = b[index]
    return other !== undefined && Math.abs(size - other) < SIZE_TOLERANCE
  })
}

const Surface = defineComponent({
  name: 'DockSurfaceInternal',
  props: {
    state: { type: Object as PropType<LayoutState>, required: true },
    canSplit: { type: Boolean, required: true },
    hideSplitWhenBlocked: { type: Boolean, default: false },
    dropZones: { type: String as PropType<'edges' | 'horizontal'>, default: 'edges' },
    minPaneFraction: { type: Number, default: MIN_PANE_FRACTION },
    canAddTab: { type: Function as PropType<((paneId: PaneId) => boolean) | undefined>, default: undefined },
    canCloseTab: { type: Function as PropType<((tabId: TabId) => boolean) | undefined>, default: undefined },
    intents: { type: Object as PropType<DockIntents>, required: true },
    labels: { type: Object as PropType<DockLabels>, required: true },
    renderTab: { type: Function as PropType<TabRenderer>, required: true },
    renderTabTitle: { type: Function as PropType<TabRenderer | undefined>, default: undefined },
    tabMenuOpen: { type: Boolean as PropType<boolean | undefined>, default: undefined },
    getTabTriggerProps: { type: Function as PropType<DockSurfaceProps['getTabTriggerProps']>, default: undefined },
    renderTabMenuItems: { type: Function as PropType<TabMenuExtras | undefined>, default: undefined },
    chrome: { type: null as unknown as PropType<VNodeChild>, default: undefined },
    onRoom: { type: Function as PropType<((fits: ReadonlyMap<PaneId, HalvesFit>) => void) | undefined>, default: undefined },
    draw: { type: Function as PropType<(callbacks: PaneCallbacks, preview: SizePreview | undefined) => VNodeChild>, required: true },
  },
  setup(props) {
    const surface = ref<HTMLDivElement | null>(null)
    const preview = ref<Preview>(NO_PREVIEW)
    const fits = ref<ReadonlyMap<PaneId, HalvesFit>>(NO_FITS)
    const begin = useGesture(() => { preview.value = NO_PREVIEW })

    const withSurface = (use: (root: HTMLElement) => void): void => {
      const root = surface.value
      if (root === null) return
      use(root)
    }

    const remeasure = (): void => {
      withSurface((root) => {
        const next = measurePaneFits(root, props.hideSplitWhenBlocked)
        if (!sameFits(fits.value, next)) fits.value = next
      })
    }

    watch(
      () => [surface.value, props.state, props.canSplit, props.hideSplitWhenBlocked] as const,
      ([root], _prev, onCleanup) => {
        if (root === null) return
        remeasure()
        if (typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver(remeasure)
        observer.observe(root)
        for (const box of root.querySelectorAll('[data-dockkit-pane], [data-dockkit-strip], [data-dockkit-strip-tabs], [data-dockkit-strip-fill]')) {
          observer.observe(box, { box: 'border-box' })
        }
        onCleanup(() => { observer.disconnect() })
      },
      { flush: 'post', immediate: true },
    )

    watch(
      () => fits.value,
      (nextFits) => { props.onRoom?.(nextFits) },
      { immediate: true },
    )

    const splitBlock = (paneId: PaneId): SplitBlock | undefined => {
      if (!props.canSplit) return 'budget'
      return fitOf(fits.value, paneId).row ? undefined : 'width'
    }

    return () => {
      const { state, canSplit, dropZones, minPaneFraction, hideSplitWhenBlocked, intents, labels } = props
      const callbacks: PaneCallbacks = {
        onFocusTab: intents.focusTab.bind(intents),
        onFocusPane: intents.focusPane.bind(intents),
        onSplitPane: intents.splitPane.bind(intents),
        onAddTab: intents.addTab.bind(intents),
        onCloseTab: intents.closeTab.bind(intents),
        onTabPressed: (tabId, event) => {
          const targetElement = event.currentTarget as HTMLElement
          withSurface((root) => {
            const startX = event.clientX
            const startY = event.clientY
            let dragging = false
            begin(targetElement, event.pointerId, {
              move: (moved) => {
                if (!dragging) {
                  if (!passedThreshold(startX, startY, moved.clientX, moved.clientY)) return
                  dragging = true
                }
                preview.value = {
                  ...NO_PREVIEW,
                  draggingTabId: tabId,
                  dropTarget: hitTest(root, moved.clientX, moved.clientY, tabId, canSplit, fits.value, dropZones),
                }
              },
              up: (released) => {
                if (!dragging) return
                const target = hitTest(root, released.clientX, released.clientY, tabId, canSplit, fits.value, dropZones)
                if (target === undefined) {
                  if (containsPoint(root.getBoundingClientRect(), released.clientX, released.clientY)) return
                  if (intents.dropOutside?.(tabId, released.clientX, released.clientY) === true) return
                  intents.floatTab(tabId, floatRectAt(released.clientX, released.clientY, FLOAT_DEFAULT_SIZE))
                  return
                }
                if (target.kind === 'strip') intents.placeTab(tabId, target.paneId, target.index)
                else intents.dropTab(tabId, target.paneId, target.zone)
              },
            })
          })
        },
        onDividerPressed: (splitId, index, event) => {
          const dividerElement = event.currentTarget as HTMLElement
          const container = dividerElement.parentElement
          if (container === null) return
          const split = getSplit(state, splitId)
          const box = container.getBoundingClientRect()
          const drag: DividerDrag = {
            splitId,
            index,
            axis: split.axis,
            origin: split.axis === 'row' ? event.clientX : event.clientY,
            extent: split.axis === 'row' ? box.width : box.height,
            sizes: split.sizes,
          }
          begin(dividerElement, event.pointerId, {
            move: (moved) => {
              preview.value = {
                ...NO_PREVIEW,
                sizes: { splitId, sizes: draggedSizes(drag, moved.clientX, moved.clientY, minPaneFraction) },
              }
            },
            up: (released) => {
              const sizes = draggedSizes(drag, released.clientX, released.clientY, minPaneFraction)
              if (sameSizes(sizes, drag.sizes)) return
              intents.resizeSplit(splitId, sizes)
            },
          })
        },
        splitBlock,
        hideSplitWhenBlocked,
        canAddTab: props.canAddTab ?? ALWAYS,
        canCloseTab: props.canCloseTab ?? ALWAYS,
        dropTarget: preview.value.dropTarget,
        horizontalDrops: dropZones === 'horizontal',
        draggingTabId: preview.value.draggingTabId,
        labels,
        renderTab: props.renderTab,
        renderTabTitle: props.renderTabTitle,
        renderTabMenuItems: props.renderTabMenuItems,
        getTabTriggerProps: props.getTabTriggerProps,
        tabMenuOpen: props.tabMenuOpen,
        chromePaneId: topRightPaneId(state),
        chrome: props.chrome,
      }

      return h('div', {
        ref: surface,
        class: css.surface,
        'data-dockkit-surface': '',
        'data-dockkit-drop-zones': dropZones,
      }, [props.draw(callbacks, preview.value.sizes)])
    }
  },
})

export const DockSurface: DefineComponent<DockSurfaceProps> = defineComponent((props: DockSurfaceProps) => {
  const draw = (callbacks: PaneCallbacks, preview: SizePreview | undefined) =>
    h(PaneTree, { state: props.state, nodeId: props.state.rootId, callbacks, preview })
  return () => h(Surface as unknown as DefineComponent<DockSurfaceProps & { draw: typeof draw }>, { ...props, draw })
}, {
  name: 'DockSurface',
  props: ['state', 'canSplit', 'hideSplitWhenBlocked', 'dropZones', 'minPaneFraction', 'canAddTab', 'canCloseTab', 'intents', 'labels', 'renderTab', 'renderTabTitle', 'tabMenuOpen', 'getTabTriggerProps', 'renderTabMenuItems', 'chrome', 'onRoom'],
}) as unknown as DefineComponent<DockSurfaceProps>

export type DockLayoutProps = DockSurfaceProps & TabRetention

export const DockLayout: DefineComponent<DockLayoutProps> = defineComponent((props: DockLayoutProps) => {
  const draw = (callbacks: PaneCallbacks, preview: SizePreview | undefined) =>
    h(TabLayout, {
      state: props.state,
      callbacks,
      preview,
      intents: props.intents,
      keepMounted: props.keepMounted,
      useTabNavigation: props.useTabNavigation,
      active: props.active,
    })
  return () => h(Surface as unknown as DefineComponent<DockSurfaceProps & { draw: typeof draw }>, { ...props, draw })
}, {
  name: 'DockLayout',
  props: ['state', 'canSplit', 'hideSplitWhenBlocked', 'dropZones', 'minPaneFraction', 'canAddTab', 'canCloseTab', 'intents', 'labels', 'renderTab', 'renderTabTitle', 'tabMenuOpen', 'getTabTriggerProps', 'renderTabMenuItems', 'chrome', 'onRoom', 'keepMounted', 'useTabNavigation', 'active'],
}) as unknown as DefineComponent<DockLayoutProps>
