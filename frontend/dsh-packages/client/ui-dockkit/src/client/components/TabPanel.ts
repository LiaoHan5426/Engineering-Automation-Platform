/**
 * One pane: its tab strip (drag source, drop target, split control) and the
 * active tab's body with the dock preview overlay.
 */
import { Fragment, defineComponent, h, onBeforeUnmount, ref, watch, type DefineComponent, type PropType, type Ref } from 'vue'
import clsx from 'clsx'
import { IconCloseFillRegular, IconPlusOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { DockZone, LayoutState, PaneId, PaneNode, TabId, TabRecord } from '../contract/types.ts'
import { getTab } from '../engine/tree.ts'
import type { PaneCallbacks, SplitBlock } from './render.ts'
import { TabBody } from './TabBody.ts'
import { TabMenu } from './TabMenu.ts'
import { TabTitle } from './TabTitle.ts'
import css from './dockkit.module.css'

const PANEL_FRAME = 'M9.67272 0.522841C10.8339 0.522841 11.76 0.522714 12.4963 0.602493C13.2453 0.683657 13.8789 0.854248 14.4264 1.25197C14.7504 1.48739 15.0355 1.77247 15.2709 2.0965C15.6686 2.64394 15.8392 3.27758 15.9204 4.02655C16.0002 4.7629 16 5.68895 16 6.85014V9.14986C16 10.3111 16.0002 11.2371 15.9204 11.9735C15.8392 12.7224 15.6686 13.3561 15.2709 13.9035C15.0355 14.2275 14.7504 14.5126 14.4264 14.748C13.8789 15.1458 13.2453 15.3163 12.4963 15.3975C11.76 15.4773 10.8339 15.4772 9.67272 15.4772H6.3273C5.16611 15.4772 4.24006 15.4773 3.50371 15.3975C2.75474 15.3163 2.1211 15.1458 1.57366 14.748C1.24963 14.5126 0.964549 14.2275 0.729131 13.9035C0.331407 13.3561 0.160817 12.7224 0.0796529 11.9735C-0.000126137 11.2371 1.25338e-09 10.3111 1.25338e-09 9.14986V6.85014C1.25329e-09 5.68895 -0.000126137 4.7629 0.0796529 4.02655C0.160817 3.27758 0.331407 2.64394 0.729131 2.0965C0.964549 1.77247 1.24963 1.48739 1.57366 1.25197C2.1211 0.854248 2.75474 0.683657 3.50371 0.602493C4.24006 0.522714 5.16611 0.522841 6.3273 0.522841H9.67272ZM4.1828 14.0873L5.54303 14.1118C5.78636 14.1128 6.04709 14.1169 6.3273 14.1169H9.67272C10.8639 14.1169 11.7032 14.1164 12.3493 14.0465C12.9824 13.9779 13.3497 13.8494 13.6268 13.6482C13.8354 13.4966 14.0195 13.3125 14.1711 13.1039C14.3723 12.8268 14.5007 12.4595 14.5693 11.8264C14.6393 11.1803 14.6398 10.341 14.6398 9.14986V6.85014C14.6398 5.65896 14.6393 4.81967 14.5693 4.1736C14.5007 3.54048 14.3723 3.17318 14.1711 2.89609C14.0195 2.68747 13.8354 2.50337 13.6268 2.35179C13.3497 2.1506 12.9824 2.02212 12.3493 1.95353C11.7032 1.88358 10.8639 1.88307 9.67272 1.88307H6.3273C6.04709 1.88307 5.78636 1.8862 5.54303 1.88715L4.1828 1.91166C3.99125 1.9216 3.8148 1.93577 3.65076 1.95353C3.01764 2.02212 2.65034 2.1506 2.37325 2.35179C2.16463 2.50337 1.98052 2.68747 1.82895 2.89609C1.62776 3.17318 1.49928 3.54048 1.43069 4.1736C1.36074 4.81967 1.36023 5.65896 1.36023 6.85014V9.14986C1.36023 10.341 1.36074 11.1803 1.43069 11.8264C1.49928 12.4595 1.62776 12.8268 1.82895 13.1039C1.98052 13.3125 2.16463 13.4966 2.37325 13.6482C2.65034 13.8494 3.01764 13.9779 3.65076 14.0465C3.81478 14.0642 3.99127 14.0774 4.1828 14.0873Z'

function SplitGlyph() {
  return h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' }, [
    h('path', { d: 'M13.5 1.5H2.5C1.94772 1.5 1.5 1.94772 1.5 2.5V13.5C1.5 14.0523 1.94772 14.5 2.5 14.5H13.5C14.0523 14.5 14.5 14.0523 14.5 13.5V2.5C14.5 1.94772 14.0523 1.5 13.5 1.5Z', stroke: 'currentColor' }),
    h('path', { d: 'M8 1.5V14.5', stroke: 'currentColor' }),
  ])
}

const ZONE_FILL: Record<DockZone, string> = {
  center: 'M4.56 3.48H11.44A1.6 1.6 0 0 1 13.04 5.08V10.92A1.6 1.6 0 0 1 11.44 12.52H4.56A1.6 1.6 0 0 1 2.96 10.92V5.08A1.6 1.6 0 0 1 4.56 3.48Z',
  left: 'M4 0.523H8V15.477H4A4 4 0 0 1 0 11.477V4.523A4 4 0 0 1 4 0.523Z',
  right: 'M8 0.523H12A4 4 0 0 1 16 4.523V11.477A4 4 0 0 1 12 15.477H8Z',
  top: 'M0 8V4.523A4 4 0 0 1 4 0.523H12A4 4 0 0 1 16 4.523V8Z',
  bottom: 'M0 8H16V11.477A4 4 0 0 1 12 15.477H4A4 4 0 0 1 0 11.477Z',
}

function ZoneGlyph(zone: DockZone) {
  return h('svg', { width: 16, height: 16, viewBox: '-1 -1 18 18', fill: 'none', 'aria-hidden': 'true' }, [
    h('path', { 'fill-rule': 'evenodd', 'clip-rule': 'evenodd', d: PANEL_FRAME, fill: 'currentColor' }),
    h('path', { d: ZONE_FILL[zone], fill: 'currentColor' }),
  ])
}

function DockHint(zone: DockZone, active: boolean, labels: PaneCallbacks['labels']) {
  return h('div', {
    class: css.dockHint,
    'data-dockkit-dock-zone': zone,
    'data-dockkit-drop-active': active ? '' : undefined,
  }, [
    h('div', { class: css.dockHintCard }, [
      ZoneGlyph(zone),
      h('span', { class: css.dockHintLabel }, labels.dropZone[zone]),
    ]),
  ])
}

export interface TabPanelProps {
  readonly state: LayoutState
  readonly pane: PaneNode
  readonly callbacks: PaneCallbacks
}

function chipToFocus(key: string, tabs: readonly TabId[], tabId: TabId): TabId | undefined {
  const count = tabs.length
  const index = tabs.indexOf(tabId)
  switch (key) {
    case 'ArrowLeft': return tabs[(index - 1 + count) % count]
    case 'ArrowRight': return tabs[(index + 1) % count]
    case 'Home': return tabs[0]
    case 'End': return tabs.at(-1)
    default: return undefined
  }
}

function selects(key: string): boolean {
  return key === 'Enter' || key === ' '
}

function jumpTo(element: HTMLElement, left: number): void {
  element.style.scrollBehavior = 'auto'
  element.scrollLeft = left
  element.style.removeProperty('scroll-behavior')
}

function alignChip(chip: HTMLElement, behavior: ScrollBehavior): void {
  if (typeof chip.scrollIntoView !== 'function') return
  chip.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior })
}

function useActiveChipInView(
  box: Ref<HTMLDivElement | null>,
  chips: ReadonlyMap<TabId, HTMLElement>,
  getTabs: () => readonly TabId[],
  getActiveTabId: () => TabId | undefined,
  getPaneId: () => PaneId,
  offsets: Map<PaneId, number> | undefined,
): void {
  const placed = ref<PaneId | undefined>(undefined)

  watch(
    () => getPaneId(),
    (paneId, _prev, onCleanup) => {
      if (offsets === undefined) return
      onCleanup(() => {
        if (box.value !== null) offsets.set(paneId, box.value.scrollLeft)
      })
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    if (offsets !== undefined && box.value !== null) {
      offsets.set(getPaneId(), box.value.scrollLeft)
    }
  })

  watch(
    () => [box.value, getTabs(), getActiveTabId(), getPaneId()] as const,
    ([element, , activeTabId, paneId]) => {
      const chip = activeTabId === undefined ? undefined : chips.get(activeTabId)
      if (element === null || chip === undefined) return
      const first = placed.value !== paneId
      placed.value = paneId
      const recorded = first ? offsets?.get(paneId) : undefined
      if (recorded !== undefined) jumpTo(element, recorded)
      alignChip(chip, first && recorded === undefined ? 'instant' : 'auto')
    },
    { flush: 'post', immediate: true },
  )
}

function splitBlockedTitle(labels: PaneCallbacks['labels'], block: SplitBlock): string {
  switch (block) {
    case 'budget': return labels.splitPaneDisabled
    case 'width': return labels.splitPaneNarrow
  }
}

interface TabStripProps extends TabPanelProps {
  readonly offsets?: Map<PaneId, number> | undefined
}

export const TabStrip: DefineComponent<TabStripProps> = defineComponent({
  name: 'TabStrip',
  props: {
    state: { type: Object as PropType<LayoutState>, required: true },
    pane: { type: Object as PropType<PaneNode>, required: true },
    callbacks: { type: Object as PropType<PaneCallbacks>, required: true },
    offsets: { type: Object as PropType<Map<PaneId, number> | undefined>, default: undefined },
  },
  setup(props) {
    const menu = ref<{ readonly tabId: TabId; readonly anchor: HTMLElement } | undefined>(undefined)
    const chips = new Map<TabId, HTMLElement>()
    const stripTabs = ref<HTMLDivElement | null>(null)
    useActiveChipInView(
      stripTabs,
      chips,
      () => props.pane.tabs,
      () => props.pane.activeTabId,
      () => props.pane.id,
      props.offsets,
    )

    const clearMenu = (): void => { menu.value = undefined }

    const activate = (tabId: TabId): void => {
      if (props.state.activePaneId === props.pane.id && props.pane.activeTabId === tabId) return
      props.callbacks.onFocusTab(tabId)
    }

    const focusChip = (tabId: TabId): void => {
      const chip = chips.get(tabId)
      if (chip === undefined) return
      chip.focus()
    }

    return () => {
      const { state, pane, callbacks } = props
      const block = callbacks.splitBlock(pane.id)
      const target = callbacks.dropTarget
      const stripIndex = target !== undefined && target.kind === 'strip' && target.paneId === pane.id
        ? target.index
        : undefined

      return h('div', {
        class: css.tabStrip,
        role: 'tablist',
        'data-dockkit-strip': pane.id,
        'data-window-drag': state.floats.length === 0 ? '' : undefined,
      }, [
        h('div', {
          ref: stripTabs,
          class: css.stripTabs,
          role: 'presentation',
          'data-dockkit-strip-tabs': pane.id,
          'data-window-drag-exclude': '',
        }, [
          ...pane.tabs.map((tabId, index) => {
            const tab: TabRecord = getTab(state, tabId)
            const selected = tabId === pane.activeTabId
            const closable = callbacks.canCloseTab(tabId)
            const quiet = !closable && pane.tabs.length === 1
            const onKeyDown = (event: KeyboardEvent): void => {
              if (event.target !== event.currentTarget) return
              if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return
              const next = chipToFocus(event.key, pane.tabs, tabId)
              if (next !== undefined) { event.preventDefault(); focusChip(next); return }
              if (selects(event.key)) { event.preventDefault(); activate(tabId) }
            }
            const triggerProps = callbacks.getTabTriggerProps?.(tab, pane.id, {
              onKeydown: onKeyDown,
              tabindex: selected ? 0 : -1,
            }) ?? {
              onKeydown: onKeyDown,
              onContextmenu: (event: MouseEvent) => {
                event.preventDefault()
                event.stopPropagation()
                const anchor = event.currentTarget as HTMLElement
                menu.value = menu.value?.tabId === tabId ? undefined : { tabId, anchor }
              },
            }

            return h(Fragment, { key: tabId }, [
              index > 0 || stripIndex === index
                ? h('div', {
                  class: clsx(css.slot, stripIndex === index && css.slotCaret),
                  'data-dockkit-caret': stripIndex === index ? index : undefined,
                })
                : null,
              h('div', {
                role: 'tab',
                'aria-selected': selected,
                tabindex: selected ? 0 : -1,
                class: clsx(
                  css.tab,
                  selected && css.tabActive,
                  quiet && css.tabQuiet,
                  callbacks.draggingTabId === tabId && css.tabDragging,
                ),
                'data-dockkit-tab': tabId,
                'data-dockkit-tab-quiet': quiet ? '' : undefined,
                ref: (element: unknown) => {
                  if (element instanceof HTMLElement) chips.set(tabId, element)
                  else chips.delete(tabId)
                },
                onPointerdown: (event: PointerEvent) => {
                  if (event.button !== 0) return
                  callbacks.onTabPressed(tabId, event)
                },
                onMousedown: (event: MouseEvent) => {
                  if (event.button === 1) event.preventDefault()
                },
                onAuxclick: (event: MouseEvent) => {
                  if (event.button !== 1) return
                  event.preventDefault()
                  event.stopPropagation()
                  if (closable && event.buttons === 0) callbacks.onCloseTab(tabId)
                },
                onClick: (event: MouseEvent) => {
                  event.stopPropagation()
                  activate(tabId)
                },
                ...triggerProps,
              }, [
                h(TabTitle, null, () => callbacks.renderTabTitle?.(tab) ?? tab.title),
                closable
                  ? h(Tooltip, {
                    disabled: menu.value !== undefined || callbacks.tabMenuOpen === true,
                    label: callbacks.labels.closeTab,
                    ...(callbacks.labels.closeTabKeys === undefined ? {} : { shortcutKeys: callbacks.labels.closeTabKeys }),
                    side: 'bottom',
                    delayMs: 500,
                  }, () => h('button', {
                    type: 'button',
                    class: css.tabClose,
                    'aria-label': callbacks.labels.closeTab,
                    'aria-keyshortcuts': callbacks.labels.closeTabShortcut,
                    'data-dockkit-tab-close': tabId,
                    onPointerdown: (event: PointerEvent) => { event.stopPropagation() },
                    onClick: (event: MouseEvent) => {
                      event.stopPropagation()
                      callbacks.onCloseTab(tabId)
                    },
                  }, [h(IconCloseFillRegular, { size: 14 })]))
                  : null,
                menu.value !== undefined && menu.value.tabId === tabId
                  ? h(TabMenu, {
                    labels: callbacks.labels,
                    anchor: menu.value.anchor,
                    onClose: closable ? () => { clearMenu(); callbacks.onCloseTab(tabId) } : undefined,
                    onDismiss: clearMenu,
                    extras: callbacks.renderTabMenuItems?.(tab, clearMenu),
                  })
                  : null,
              ]),
            ])
          }),
          stripIndex === pane.tabs.length
            ? h('div', { class: clsx(css.slot, css.slotCaret), 'data-dockkit-caret': stripIndex })
            : null,
        ]),
        callbacks.canAddTab(pane.id)
          ? h(Tooltip, { label: callbacks.labels.addTab, side: 'bottom', delayMs: 500 }, () =>
            h('button', {
              type: 'button',
              class: css.addTab,
              'aria-label': callbacks.labels.addTab,
              'data-dockkit-add-tab': pane.id,
              onClick: (event: MouseEvent) => {
                event.stopPropagation()
                callbacks.onAddTab(pane.id)
              },
            }, [h(IconPlusOutlineRegular, { size: 14 })]))
          : null,
        h('div', { class: css.stripFill, 'data-dockkit-strip-fill': '' }),
        !(callbacks.hideSplitWhenBlocked && block !== undefined)
          ? h(Tooltip, {
            label: block === undefined ? callbacks.labels.splitPane : splitBlockedTitle(callbacks.labels, block),
            ...(callbacks.labels.splitPaneKeys === undefined ? {} : { shortcutKeys: callbacks.labels.splitPaneKeys }),
            side: 'bottom',
            delayMs: 500,
            openOnClick: block !== undefined,
          }, () => h('span', {
            'data-dockkit-split-control': '',
            tabindex: block === undefined ? undefined : 0,
            'aria-label': block === undefined ? undefined : splitBlockedTitle(callbacks.labels, block),
            onClick: (event: MouseEvent) => { if (block !== undefined) event.stopPropagation() },
          }, [
            h('button', {
              type: 'button',
              class: css.iconButton,
              'aria-label': callbacks.labels.splitPane,
              'aria-keyshortcuts': callbacks.labels.splitPaneShortcut,
              disabled: block !== undefined,
              'data-dockkit-split-button': pane.id,
              'data-dockkit-split-blocked': block,
              onClick: (event: MouseEvent) => {
                event.stopPropagation()
                callbacks.onSplitPane(pane.id)
              },
            }, [SplitGlyph()]),
          ]))
          : null,
        pane.id === callbacks.chromePaneId && callbacks.chrome !== undefined
          ? h('div', {
            class: css.stripChrome,
            'data-dockkit-strip-chrome': '',
            onClick: (event: MouseEvent) => { event.stopPropagation() },
          }, [callbacks.chrome])
          : null,
      ])
    }
  },
}) as unknown as DefineComponent<TabStripProps>

export const PaneDropHints: DefineComponent<Pick<TabPanelProps, 'pane' | 'callbacks'>> = defineComponent({
  name: 'PaneDropHints',
  props: {
    pane: { type: Object as PropType<PaneNode>, required: true },
    callbacks: { type: Object as PropType<PaneCallbacks>, required: true },
  },
  setup(props) {
    return () => {
      const target = props.callbacks.dropTarget
      const zone = target?.kind === 'zone' && target.paneId === props.pane.id ? target.zone : undefined
      if (zone === undefined) return null
      return [
        h('div', { class: css.dockScrim, 'data-dockkit-dock-scrim': '' }),
        props.callbacks.horizontalDrops && zone !== 'center'
          ? [
            DockHint('left', zone === 'left', props.callbacks.labels),
            DockHint('right', zone === 'right', props.callbacks.labels),
          ]
          : DockHint(zone, true, props.callbacks.labels),
      ]
    }
  },
}) as unknown as DefineComponent<Pick<TabPanelProps, 'pane' | 'callbacks'>>

export const TabPanel: DefineComponent<TabPanelProps> = defineComponent({
  name: 'TabPanel',
  props: {
    state: { type: Object as PropType<LayoutState>, required: true },
    pane: { type: Object as PropType<PaneNode>, required: true },
    callbacks: { type: Object as PropType<PaneCallbacks>, required: true },
  },
  setup(props) {
    return () => {
      const { state, pane, callbacks } = props
      const active = pane.activeTabId === undefined ? undefined : getTab(state, pane.activeTabId)
      return h('section', {
        class: css.pane,
        'data-dockkit-pane': pane.id,
        tabindex: -1,
        'data-dockkit-pane-active': state.activePaneId === pane.id ? '' : undefined,
        onClick: () => {
          if (state.activePaneId !== pane.id) callbacks.onFocusPane(pane.id)
        },
      }, [
        h(TabStrip, { state, pane, callbacks }),
        h('div', { class: css.paneBody, 'data-dockkit-pane-body': '' }, [
          active === undefined
            ? h('p', { class: css.empty }, callbacks.labels.emptyPane)
            : h(TabBody, { tab: active, renderTab: callbacks.renderTab }),
          h(PaneDropHints, { pane, callbacks }),
        ]),
      ])
    }
  },
}) as unknown as DefineComponent<TabPanelProps>
