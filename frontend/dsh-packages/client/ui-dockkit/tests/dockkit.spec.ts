// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  DockController,
  DockLayout,
  DockSurface,
  FloatLayer,
  createIdMinter,
  createInitialState,
  type DockIntents,
  type DockLabels,
} from '../src/client/index.ts'

const LABELS: DockLabels = {
  emptyPane: 'Empty',
  splitPane: 'Split',
  splitPaneDisabled: 'Split disabled',
  splitPaneNarrow: 'Too narrow',
  closeTab: 'Close',
  addTab: 'Add',
  dockFloat: 'Dock',
  closeFloat: 'Close float',
  dropZone: {
    center: 'Center',
    left: 'Left',
    right: 'Right',
    top: 'Top',
    bottom: 'Bottom',
  },
}

describe('@deepseek-ai/dsh-client-ui-dockkit', () => {
  const cleanups: Array<() => void> = []

  afterEach(() => {
    while (cleanups.length > 0) cleanups.pop()?.()
  })

  function mountVue(render: () => unknown): HTMLElement {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(defineComponent({ render }))
    app.mount(host)
    cleanups.push(() => {
      app.unmount()
      host.remove()
    })
    return host
  }

  it('runs DockController split, focus, float and unfloat operations', () => {
    const controller = new DockController({
      makeInitialTab: (id) => ({ id, kind: 'files', title: 'Files' }),
      makePaneTab: (id) => ({ id, kind: 'terminal', title: 'Terminal' }),
    })

    expect(Object.keys(controller.getSnapshot().state.tabs)).toHaveLength(1)
    const paneId = controller.getSnapshot().state.activePaneId
    controller.splitPane(paneId)
    expect(Object.keys(controller.getSnapshot().state.tabs)).toHaveLength(2)
    const tabId = Object.keys(controller.getSnapshot().state.tabs)[0] as never
    controller.floatTab(tabId, { x: 40, y: 40, width: 320, height: 240 })
    expect(controller.getSnapshot().state.floats).toHaveLength(1)
    const floatPaneId = controller.getSnapshot().state.floats[0]!
    controller.unfloatPane(floatPaneId)
    expect(controller.getSnapshot().state.floats).toHaveLength(0)
  })

  it('renders DockSurface and DockLayout and dispatches focusTab & splitPane', async () => {
    const controller = new DockController({
      makeInitialTab: (id) => ({ id, kind: 'files', title: 'Files' }),
      makePaneTab: (id) => ({ id, kind: 'terminal', title: 'Terminal' }),
    })
    controller.addTab(controller.getSnapshot().state.activePaneId)
    const state = controller.getSnapshot().state
    const pane = state.nodes[state.activePaneId]
    expect(pane?.kind).toBe('pane')
    const tabIds = pane?.kind === 'pane' ? pane.tabs : []
    const firstTabId = tabIds[0]!
    controller.focusTab(firstTabId)
    const focusedState = controller.getSnapshot().state

    const intents: DockIntents = {
      focusTab: vi.fn(),
      focusPane: vi.fn(),
      splitPane: vi.fn(),
      addTab: vi.fn(),
      closeTab: vi.fn(),
      duplicateTab: vi.fn(),
      floatTab: vi.fn(),
      unfloatPane: vi.fn(),
      placeTab: vi.fn(),
      dropTab: vi.fn(),
      moveFloat: vi.fn(),
      resizeFloat: vi.fn(),
      resizeSplit: vi.fn(),
    }

    const host = mountVue(() =>
      h(DockSurface, {
        state: focusedState,
        canSplit: true,
        intents,
        labels: LABELS,
        renderTab: (tab) => h('div', { 'data-testid': `body-${tab.kind}` }, tab.title),
        chrome: h('span', { 'data-testid': 'chrome' }, 'Chrome'),
      }),
    )

    expect(host.querySelector('[data-dockkit-surface]')).not.toBeNull()
    expect(host.querySelector('[data-testid="body-files"]')?.textContent).toBe('Files')
    expect(host.querySelector('[data-testid="chrome"]')?.textContent).toBe('Chrome')

    const secondChip = host.querySelector(`[data-dockkit-tab="${tabIds[1]}"]`) as HTMLElement
    secondChip.click()
    await nextTick()
    expect(intents.focusTab).toHaveBeenCalledWith(tabIds[1])

    const splitBtn = host.querySelector('[data-dockkit-split-button]') as HTMLButtonElement
    splitBtn.click()
    expect(intents.splitPane).toHaveBeenCalledWith(focusedState.activePaneId)

    const layoutHost = mountVue(() =>
      h(DockLayout, {
        state: { ...focusedState, expanded: true },
        canSplit: true,
        intents,
        labels: LABELS,
        renderTab: (tab) => h('div', { 'data-testid': `layout-${tab.kind}` }, tab.title),
      }),
    )
    expect(layoutHost.querySelector('[data-testid="layout-files"]')?.textContent).toBe('Files')
  })

  it('renders FloatLayer and handles dock and close actions', () => {
    const ids = createIdMinter()
    const initial = createInitialState(ids, (id) => ({ id, kind: 'files', title: 'Files' }))
    expect(initial.activePaneId).toBeDefined()

    const controller = new DockController({
      makeInitialTab: (id) => ({ id, kind: 'files', title: 'Files' }),
      makePaneTab: (id) => ({ id, kind: 'terminal', title: 'Terminal' }),
    })
    controller.addTab(controller.getSnapshot().state.activePaneId)
    const tabId = Object.keys(controller.getSnapshot().state.tabs)[0] as never
    controller.floatTab(tabId, { x: 20, y: 20, width: 320, height: 240 })
    const state = controller.getSnapshot().state
    const floatPaneId = state.floats[0]!

    const intents: DockIntents = {
      focusTab: vi.fn(),
      focusPane: vi.fn(),
      splitPane: vi.fn(),
      addTab: vi.fn(),
      closeTab: vi.fn(),
      duplicateTab: vi.fn(),
      floatTab: vi.fn(),
      unfloatPane: vi.fn(),
      placeTab: vi.fn(),
      dropTab: vi.fn(),
      moveFloat: vi.fn(),
      resizeFloat: vi.fn(),
      resizeSplit: vi.fn(),
    }

    const host = mountVue(() =>
      h(FloatLayer, {
        state,
        intents,
        labels: LABELS,
        renderTab: (tab) => h('div', { 'data-testid': 'float-body' }, tab.title),
      }),
    )

    expect(host.querySelector(`[data-dockkit-float="${floatPaneId}"]`)).not.toBeNull()
    expect(host.querySelector('[data-testid="float-body"]')?.textContent).toBe('Files')

    const dockBtn = host.querySelector(`[data-dockkit-float-dock="${floatPaneId}"]`) as HTMLButtonElement
    dockBtn.click()
    expect(intents.unfloatPane).toHaveBeenCalledWith(floatPaneId)

    const closeBtn = host.querySelector(`[data-dockkit-float-close="${floatPaneId}"]`) as HTMLButtonElement
    closeBtn.click()
    expect(intents.closeTab).toHaveBeenCalledWith(tabId)
  })
})
