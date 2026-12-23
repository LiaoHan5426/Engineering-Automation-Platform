// @vitest-environment jsdom
import { computed, createApp, defineComponent, h, nextTick, ref } from 'vue'
import { Context } from '@deepseek-ai/cordis'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { apply, inject, type MainPanelId } from '../src/client/index.ts'
import { AppFrame } from '../src/client/AppFrame.ts'
import { DocumentTitle } from '../src/client/DocumentTitle.ts'
import { createLayoutStore } from '../src/client/stores.ts'

describe('@deepseek-ai/dsh-client-ui-layout-vue', () => {
  const cleanups: Array<() => void> = []

  afterEach(() => {
    while (cleanups.length > 0) cleanups.pop()?.()
    document.body.removeAttribute('data-ds-dark-theme')
    document.documentElement.removeAttribute('data-ds-theme-source')
    document.documentElement.style.colorScheme = ''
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

  it('registers layout service, root slot, shortcut, and theme presenter', async () => {
    const ctx = new Context()
    const mainEntries = ref<Array<{ options: { key?: string } }>>([{ options: { key: 'panel-a' } }])
    const mainListeners = new Set<() => void>()
    const rootRegistrations: Array<{ name: string; children?: Record<string, unknown> }> = []
    const provideRoot = vi.fn(() => () => {})
    const registerLocale = vi.fn(() => () => {})
    const registerShortcut = vi.fn(() => () => {})

    ctx.provide('locale', {
      register: registerLocale,
      bind: () => (key: string) => key,
    })
    ctx.provide('theme', {
      getTheme: () => ({
        preference: 'dark',
        active: { id: 'dark', colorScheme: 'dark', tokens: {} },
        fontSizes: { text: 14, code: 13, terminal: 13 },
        fontFamilies: { text: '', code: '', terminal: '' },
      }),
    })
    ctx.provide('shortcuts', {
      register: registerShortcut,
    })
    ctx.provide('slots', {
      entries: (name: string) => (name === 'main' ? mainEntries.value : []),
      subscribe: (name: string, listener: () => void) => {
        if (name === 'main') {
          mainListeners.add(listener)
          return () => { mainListeners.delete(listener) }
        }
        return () => {}
      },
      provideRoot,
      register: (desc: { name: string; children?: Record<string, unknown> }) => {
        rootRegistrations.push(desc)
        return () => {}
      },
    })

    const fiber = ctx.plugin({ inject, apply })
    cleanups.push(() => { void fiber.dispose() })
    await fiber

    expect(registerLocale).toHaveBeenCalledWith('shortcuts.layout', expect.any(Object))
    expect(provideRoot).toHaveBeenCalledTimes(1)
    expect(registerShortcut).toHaveBeenCalledWith(expect.objectContaining({ id: 'sidebar.left.toggle' }))
    expect(rootRegistrations).toHaveLength(1)
    expect(rootRegistrations[0]?.name).toBe('root')
    expect(Object.keys(rootRegistrations[0]?.children ?? {})).toEqual([
      'sidebar',
      'main',
      'rightbar',
      'shell.bottom',
      'shell.overlay',
      'shell.leading',
    ])

    const layout = ctx.get('layout')!
    expect(layout).toBeDefined()
    expect(layout.panelInfo.getSnapshot().activePanelId).toBeNull()

    expect(() => layout.selectPanel('unknown' as MainPanelId)).toThrow(
      'layout.selectPanel: main panel "unknown" is not registered',
    )

    layout.selectPanel('panel-a' as MainPanelId)
    expect(layout.panelInfo.getSnapshot().activePanelId).toBe('panel-a')

    // Removing the active panel key falls back to null.
    mainEntries.value = []
    for (const listener of mainListeners) listener()
    expect(layout.panelInfo.getSnapshot().activePanelId).toBeNull()

    expect(document.body.hasAttribute('data-ds-dark-theme')).toBe(true)
    expect(document.documentElement.getAttribute('data-ds-theme-source')).toBe('dark')
    await fiber.dispose()
    expect(document.body.hasAttribute('data-ds-dark-theme')).toBe(false)
    expect(document.documentElement.hasAttribute('data-ds-theme-source')).toBe(false)
  })

  it('renders AppFrame collapsed state and updates DocumentTitle', async () => {
    const store = createLayoutStore(null).create()
    const storeSnap = ref(store.getSnapshot())
    const unsub = store.subscribe(() => { storeSnap.value = store.getSnapshot() })
    cleanups.push(unsub)

    const sessionsSnap = ref({
      byId: {
        s1: { id: 's1', title: 'Session Alpha', retainedBy: { mainView: 1 } },
      },
    })
    const folded = ref(false)
    const sidebarOccupied = ref(true)

    const host = mountVue(() => h(AppFrame, {
      useStore: ((selector: (s: typeof storeSnap.value) => unknown) =>
        computed(() => selector(storeSnap.value))) as never,
      usePanelInfo: ((selector: (info: { activePanelId: MainPanelId | null }) => unknown) =>
        computed(() => selector(storeSnap.value.panelInfo))) as never,
      useSessions: ((selector: (s: typeof sessionsSnap.value) => unknown) =>
        computed(() => selector(sessionsSnap.value))) as never,
      useFoldedLandscape: (() => folded) as never,
      useSidebarOccupied: (() => sidebarOccupied) as never,
      actions: store.actions,
      renderSlot: ((name: string) => h('div', { 'data-slot': name })) as never,
      t: ((key: string) => key) as never,
    } as never))

    await nextTick()
    const frame = host.firstElementChild as HTMLElement
    expect(frame.hasAttribute('data-sidebar-collapsed')).toBe(false)
    expect(frame.hasAttribute('data-rightbar-collapsed')).toBe(true)
    expect(document.title).toContain('Session Alpha')

    store.actions.toggleSidebar()
    await nextTick()
    expect(frame.hasAttribute('data-sidebar-collapsed')).toBe(true)

    store.actions.openRightbar(true, false)
    await nextTick()
    expect(frame.hasAttribute('data-rightbar-collapsed')).toBe(false)
  })

  it('restores product title when DocumentTitle unmounts', async () => {
    const panelInfo = ref({ activePanelId: null as MainPanelId | null })
    const sessions = ref({ byId: { s1: { id: 's1', title: 'Chat 1', retainedBy: { mainView: 1 } } } })
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(defineComponent({
      render: () => h(DocumentTitle, {
        productTitle: 'DSH App',
        usePanelInfo: ((selector: (v: typeof panelInfo.value) => unknown) =>
          computed(() => selector(panelInfo.value))) as never,
        useSessions: ((selector: (v: typeof sessions.value) => unknown) =>
          computed(() => selector(sessions.value))) as never,
      }),
    }))
    app.mount(host)
    await nextTick()
    expect(document.title).toBe('Chat 1 — DSH App')

    app.unmount()
    host.remove()
    expect(document.title).toBe('DSH App')
  })
})
