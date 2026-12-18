// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick } from 'vue'
import { Context } from '@deepseek-ai/cordis'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { apply, inject } from '../src/client/mount.ts'
import { PluginCardBody } from '../src/client/Card.ts'

describe('@deepseek-ai/dsh-client-ui-plugin-recommendations-vue', () => {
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

  it('registers enable_official_plugin body without calling remote.$mount', async () => {
    const ctx = new Context()

    const $mount = vi.fn()
    const describeRemote = vi.fn().mockResolvedValue({ ok: true, value: { status: 'refused', reason: 'unknown' } })
    const registerLocale = vi.fn(() => () => {})
    const registerBody = vi.fn(() => () => {})
    const openBundle = vi.fn()

    ctx.provide('remote', { $mount, pluginRecommendations: { describe: describeRemote } })
    ctx.provide('remote.pluginRecommendations', { describe: describeRemote })
    ctx.provide('locale', { register: registerLocale, resolveText: (text: { en?: string }) => text.en ?? '' })
    ctx.provide('actionCards', { register: registerBody })
    ctx.provide('pluginNavigation', { openBundle })

    expect(inject).toContain('remote.pluginRecommendations')

    const fiber = ctx.plugin({ inject, apply })
    cleanups.push(() => { void fiber.dispose() })
    await fiber

    expect($mount).not.toHaveBeenCalled()
    expect(registerLocale).toHaveBeenCalledWith('pluginRecommendations', expect.any(Object))
    expect(registerBody).toHaveBeenCalledWith(expect.objectContaining({
      action: 'enable_official_plugin',
      locale: 'pluginRecommendations',
    }))
  })

  it('renders available plugin catalog text and invokes openDetails and enable', async () => {
    const catalog = createSnapshotStore<Record<string, never>>({})
    const describe = vi.fn().mockResolvedValue({
      status: 'available',
      title: { en: 'Notion' },
      description: { en: 'Connect Notion workspace' },
      enabled: false,
      connector: false,
    })
    const openDetails = vi.fn()
    const act = vi.fn().mockResolvedValue({ status: 'applied' })

    const host = mountVue(() =>
      h(PluginCardBody, {
        proposal: {
          cardId: 'card-1' as never,
          turn: 1,
          action: 'enable_official_plugin',
          title: 'Notion',
          brief: 'Enable Notion',
          details: { name: '@deepseek-ai/dsh-notion' },
        },
        decision: undefined,
        sessionId: 'sess-1' as never,
        summary: h('div', 'summary'),
        fallback: h('div', { 'data-testid': 'fallback' }, 'fallback'),
        Folded: defineComponent(() => () => null),
        act,
        t: (key: string) => key,
        catalog,
        describe,
        openDetails,
        resolveText: (text) => (typeof text === 'string' ? text : (text as { en?: string }).en ?? ''),
      }),
    )

    await new Promise(resolve => setTimeout(resolve, 0))
    await nextTick()

    expect(describe).toHaveBeenCalledWith('sess-1', 'card-1')
    expect(host.textContent).toContain('Connect Notion workspace')

    const detailsBtn = host.querySelector('button[type="button"]') as HTMLButtonElement
    detailsBtn.click()
    expect(openDetails).toHaveBeenCalledWith('@deepseek-ai/dsh-notion')

    const buttons = [...host.querySelectorAll('button')]
    const enableBtn = buttons.find(b => b.textContent === 'enable')
    expect(enableBtn).toBeDefined()
    enableBtn?.click()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(act).toHaveBeenCalledWith('enable')
  })

  it('renders fallback when proposal.details is missing plugin name', () => {
    const host = mountVue(() =>
      h(PluginCardBody, {
        proposal: {
          cardId: 'card-2' as never,
          turn: 1,
          action: 'enable_official_plugin',
          title: 'Invalid',
          brief: 'Invalid',
          details: {},
        },
        decision: undefined,
        sessionId: 'sess-1' as never,
        summary: h('div', 'summary'),
        fallback: h('div', { 'data-testid': 'fallback' }, 'fallback'),
        Folded: defineComponent(() => () => null),
        act: vi.fn(),
        t: (key: string) => key,
        catalog: createSnapshotStore({}),
        describe: vi.fn(),
        openDetails: vi.fn(),
        resolveText: () => '',
      }),
    )

    expect(host.querySelector('[data-testid="fallback"]')?.textContent).toBe('fallback')
  })
})
