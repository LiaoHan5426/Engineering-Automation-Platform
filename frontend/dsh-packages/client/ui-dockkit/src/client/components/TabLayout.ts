/** Stable tab siblings in one horizontal Grid, including viewport-positioned floats. */
import { defineComponent, h, ref, watch, type DefineComponent, type PropType } from 'vue'
import clsx from 'clsx'
import type { DockIntents } from '../contract/adapter.ts'
import type { LayoutState, PaneId, PaneNode, TabId, TabNavigation, TabRecord } from '../contract/types.ts'
import { findTabPane, floatRect, getNode, getPane } from '../engine/tree.ts'
import type { SizePreview } from './PaneTree.ts'
import type { PaneCallbacks } from './render.ts'
import { FloatHeader, floatStyle, useFloatGestures } from './FloatLayer.ts'
import { TabBody } from './TabBody.ts'
import { PaneDropHints, TabPanel, TabStrip } from './TabPanel.ts'
import css from './dockkit.module.css'

export interface TabRetention {
  readonly useTabNavigation?: ((id: TabId) => { readonly value: TabNavigation | undefined }) | undefined
  readonly keepMounted?: ((tab: TabRecord) => boolean) | undefined
  readonly active?: boolean | undefined
}

interface LayoutProps extends TabRetention {
  readonly state: LayoutState
  readonly callbacks: PaneCallbacks
  readonly preview: SizePreview | undefined
  readonly intents: DockIntents
}

const navigationProp = { type: Function as PropType<TabRetention['useTabNavigation']>, default: undefined }

const TabHost = defineComponent({
  name: 'TabHost',
  props: {
    state: { type: Object as PropType<LayoutState>, required: true },
    callbacks: { type: Object as PropType<PaneCallbacks>, required: true },
    intents: { type: Object as PropType<DockIntents>, required: true },
    tab: { type: Object as PropType<TabRecord>, required: true },
    pane: { type: Object as PropType<PaneNode>, required: true },
    column: { type: Number, required: true },
    floats: { type: Object as PropType<ReturnType<typeof useFloatGestures>>, required: true },
    getFocusRequest: { type: Function as PropType<() => { readonly tabId: TabId; readonly origin: Element | null } | undefined>, required: true },
    clearFocusRequest: { type: Function as PropType<() => void>, required: true },
    offsets: { type: Object as PropType<Map<PaneId, number>>, required: true },
    useTabNavigation: navigationProp,
    keepMounted: { type: Function as PropType<((tab: TabRecord) => boolean) | undefined>, default: undefined },
    active: { type: Boolean, default: true },
  },
  setup(props) {
    const visited = ref(false)
    // TabHost is keyed by tab id; subscribe once for its entire lifetime.
    const navigation = props.useTabNavigation?.(props.tab.id)
    let shownRevision: number | undefined
    const host = ref<HTMLElement | null>(null)
    const body = ref<HTMLDivElement | null>(null)

    const isVisible = (): boolean => {
      const floating = props.pane.host === 'float'
      const selected = floating || props.pane.activeTabId === props.tab.id
      return props.active && selected && (floating || props.state.expanded)
    }

    watch(
      () => [isVisible(), props.tab.id, host.value] as const,
      ([visible, tabId, section]) => {
        if (section === null) return
        section.inert = !visible
        const focused = document.activeElement
        if (!visible && focused instanceof HTMLElement && section.contains(focused)) focused.blur()
        const request = props.getFocusRequest()
        if (!visible || request === undefined || request.tabId !== tabId) return
        props.clearFocusRequest()
        if (focused !== null && focused !== document.body && focused !== document.documentElement && focused !== request.origin) return
        const strip = section.querySelector('[data-dockkit-strip]')
        const chip = [...strip?.querySelectorAll<HTMLElement>('[data-dockkit-tab]') ?? []]
          .find(element => element.dataset.dockkitTab === tabId)
        chip?.focus({ preventScroll: true })
      },
      { flush: 'post', immediate: true },
    )

    watch(
      () => [body.value, isVisible(), props.pane.host === 'float', props.pane.id, props.state.activePaneId] as const,
      ([element, visible, floating, paneId, activePaneId], _prev, onCleanup) => {
        if (element === null) return
        const focus = (): void => {
          if (!visible) return
          if (floating) props.floats.raise(paneId)
          else if (activePaneId !== paneId) props.callbacks.onFocusPane(paneId)
        }
        element.addEventListener('focus', focus, true)
        onCleanup(() => { element.removeEventListener('focus', focus, true) })
      },
      { immediate: true },
    )

    return () => {
      const { state, pane, tab, column, floats, offsets, callbacks, intents } = props
      const floating = pane.host === 'float'
      const selected = floating || pane.activeTabId === tab.id
      const visible = isVisible()
      const retained = props.keepMounted?.(tab) ?? false
      const current = navigation?.value
      const eager = current?.openMode === 'background-eager' && current.revision !== shownRevision
      if (visible && eager) shownRevision = current.revision
      if ((visible || eager) && !visited.value) visited.value = true

      const activePreview = floats.preview.value
      const lifted = floating && activePreview?.paneId === pane.id ? activePreview.rect : undefined
      const rect = floating ? floats.rectOf(pane.id, floatRect(pane)) : undefined
      const depth = lifted === undefined ? state.floats.indexOf(pane.id) + 1 : state.floats.length + 1

      return h('div', {
        class: clsx(css.tabCell, floating && css.floatingCell),
        hidden: !selected,
        'data-dockkit-host': floating ? 'float' : 'dock',
        'data-dockkit-column': floating ? undefined : column,
        style: {
          gridColumn: floating ? 1 : column * 2 + 1,
          gridRow: 1,
          order: floating ? depth : 0,
        },
      }, [
        h('section', {
          ref: host,
          tabindex: -1,
          class: clsx(css.tabHost, floating ? css.float : css.pane),
          'aria-hidden': !visible ? 'true' : undefined,
          'data-dockkit-content': tab.id,
          'data-dockkit-pane': !floating && selected ? pane.id : undefined,
          'data-dockkit-pane-active': !floating && state.activePaneId === pane.id ? '' : undefined,
          'data-dockkit-float': floating ? pane.id : undefined,
          'data-dockkit-float-active': floating && state.activePaneId === pane.id ? '' : undefined,
          'data-dockkit-column': !floating ? column : undefined,
          style: rect === undefined ? undefined : floatStyle(rect, lifted !== undefined),
          onPointerdown: () => { if (floating) floats.raise(pane.id) },
          onClick: () => { if (!floating && state.activePaneId !== pane.id) callbacks.onFocusPane(pane.id) },
        }, [
          h('div', { class: css.tabHostHeader }, [
            selected
              ? floating
                ? h(FloatHeader, {
                  paneId: pane.id,
                  tab,
                  labels: callbacks.labels,
                  intents,
                  renderTabTitle: callbacks.renderTabTitle,
                  canCloseTab: callbacks.canCloseTab,
                  drag: floats.drag,
                })
                : h(TabStrip, { state, pane, callbacks, offsets })
              : null,
          ]),
          h('div', {
            ref: body,
            class: clsx(css.tabHostBody, floating ? css.floatBody : css.paneBody),
            'data-dockkit-pane-body': floating ? undefined : '',
          }, [
            eager || (visited.value && (retained || (props.active && selected)))
              ? h(TabBody, { tab, renderTab: callbacks.renderTab })
              : null,
            !floating ? h(PaneDropHints, { pane, callbacks }) : null,
          ]),
          floating
            ? h('div', {
              class: css.floatResize,
              'data-dockkit-float-resize': pane.id,
              onPointerdown: (event: PointerEvent) => { floats.drag('resize', pane.id, event) },
            })
            : null,
        ]),
      ])
    }
  },
})

export const TabLayout: DefineComponent<LayoutProps> = defineComponent({
  name: 'TabLayout',
  props: {
    state: { type: Object as PropType<LayoutState>, required: true },
    callbacks: { type: Object as PropType<PaneCallbacks>, required: true },
    preview: { type: Object as PropType<SizePreview | undefined>, default: undefined },
    intents: { type: Object as PropType<DockIntents>, required: true },
    keepMounted: { type: Function as PropType<((tab: TabRecord) => boolean) | undefined>, default: undefined },
    useTabNavigation: navigationProp,
    active: { type: Boolean, default: true },
  },
  setup(props) {
    let focusRequest: { readonly tabId: TabId; readonly origin: Element | null } | undefined
    const offsets = new Map<PaneId, number>()
    const floats = useFloatGestures(() => props.state, props.intents)

    return () => {
      const { state, callbacks, preview } = props
      const tabCallbacks: PaneCallbacks = {
        ...callbacks,
        onFocusTab: (tabId) => {
          focusRequest = findTabPane(state, tabId).activeTabId === tabId
            ? undefined
            : { tabId, origin: document.activeElement }
          callbacks.onFocusTab(tabId)
        },
      }
      const root = getNode(state, state.rootId)
      if (root.kind === 'split' && (root.axis !== 'row' || root.children.length !== 2)) {
        throw new Error('DockLayout requires one pane or two horizontally split panes')
      }
      const panes = root.kind === 'pane' ? [root] : root.children.map(id => getPane(state, id))
      const sizes = root.kind === 'split' ? (preview !== undefined && preview.splitId === root.id ? preview.sizes : root.sizes) : [1]
      const columns = sizes.map(size => `minmax(0, ${size}fr)`).join(' 0px ')

      return h('div', {
        class: css.tabLayout,
        'data-dockkit-split': root.kind === 'split' ? root.id : undefined,
        style: { gridTemplateColumns: columns },
      }, [
        ...Object.values(state.tabs).sort((a, b) => a.id.localeCompare(b.id)).map((tab) => {
          const pane = findTabPane(state, tab.id)
          return h(TabHost, {
            key: tab.id,
            state,
            callbacks: tabCallbacks,
            intents: props.intents,
            tab,
            pane,
            column: panes.findIndex(candidate => candidate.id === pane.id),
            floats,
            getFocusRequest: () => focusRequest,
            clearFocusRequest: () => { focusRequest = undefined },
            offsets,
            keepMounted: props.keepMounted,
            useTabNavigation: props.useTabNavigation,
            active: props.active,
          })
        }),
        ...panes.filter(pane => pane.tabs.length === 0).map(pane =>
          h('div', {
            key: pane.id,
            class: css.emptyTabHost,
            'data-dockkit-empty': '',
            style: { gridColumn: panes.indexOf(pane) * 2 + 1, gridRow: 1 },
          }, [
            h(TabPanel, { state, pane, callbacks }),
          ]),
        ),
        root.kind === 'split'
          ? h('div', {
            class: clsx(css.divider, css.tabLayoutDivider),
            'data-dockkit-divider': `${root.id}:0`,
            style: { gridColumn: 2, gridRow: 1 },
            onPointerdown: (event: PointerEvent) => { callbacks.onDividerPressed(root.id, 0, event) },
          })
          : null,
      ])
    }
  },
}) as unknown as DefineComponent<LayoutProps>
