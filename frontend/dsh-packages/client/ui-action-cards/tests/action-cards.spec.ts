// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { Context } from '@deepseek-ai/cordis'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { apply, inject } from '../src/client/mount.ts'
import { FoldedText } from '../src/client/Card.ts'
import { SettingsRow } from '../src/client/SettingsRow.ts'

describe('@deepseek-ai/dsh-client-ui-action-cards-vue', () => {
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

  it('registers actionCards without calling remote.$mount and wires slots & settings row', async () => {
    const ctx = new Context()

    const $mount = vi.fn()
    const act = vi.fn().mockResolvedValue({ ok: true, value: { status: 'applied' } })
    const registerLocale = vi.fn(() => () => {})
    const registeredSlots: Array<{ name: string; id: string }> = []
    const registerSlot = vi.fn((desc: { name: string; id: string }) => {
      registeredSlots.push({ name: desc.name, id: desc.id })
      return () => {}
    })
    const injectSlot = vi.fn((_name: string, factory: () => () => void) => factory())
    const form = {
      getSnapshot: () => ({ status: 'ready' as const, writable: true, value: { enabled: true } }),
      subscribe: () => () => {},
      set: vi.fn().mockResolvedValue(true),
    }

    ctx.provide('remote', { $mount, actionCards: { act } })
    ctx.provide('remote.actionCards', { act })
    ctx.provide('locale', { register: registerLocale, bind: () => (key: string) => key })
    ctx.provide('slots', { inject: injectSlot, register: registerSlot })
    ctx.provide('configForms', {
      get: () => form,
      whileServed: (_ns: readonly string[], fn: () => () => void) => fn(),
    })

    expect(inject).toContain('remote.actionCards')
    expect(inject).toContain('configForms')

    const fiber = ctx.plugin({ inject, apply })
    cleanups.push(() => { void fiber.dispose() })
    await fiber

    expect($mount).not.toHaveBeenCalled()
    expect(ctx.get('actionCards')).toBeDefined()
    expect(registerLocale).toHaveBeenCalledWith('actionCards', expect.any(Object))
    expect(registeredSlots.map(s => s.id)).toEqual([
      '@deepseek-ai/dsh-client-ui-action-cards-vue',
      '@deepseek-ai/dsh-client-ui-action-cards-vue/block',
      'action-cards',
    ])

    const registry = ctx.get('actionCards')!
    const Body = defineComponent((_props: Record<string, unknown>) => () => h('div', 'body')) as never
    const disposeBody = registry.register({ action: 'test_action', locale: 'actionCards', Body })
    expect(() => registry.register({ action: 'test_action', locale: 'actionCards', Body })).toThrow(
      'action-cards: a body for "test_action" is already registered',
    )
    disposeBody()
  })

  it('folds long text at 260 Latin-letter widths and toggles expansion', async () => {
    const longText = 'A'.repeat(270)
    const host = mountVue(() =>
      h(FoldedText, {
        text: longText,
        expandLabel: 'Show more',
        collapseLabel: 'Show less',
      }),
    )

    const p = host.querySelector('p')
    const btn = host.querySelector('button')
    expect(p?.textContent?.endsWith('…')).toBe(true)
    expect(btn?.textContent).toBe('Show more')

    btn?.click()
    await nextTick()
    expect(p?.textContent).toBe(longText)
    expect(btn?.textContent).toBe('Show less')
  })

  it('renders SettingsRow and shows alert when setEnabled is refused', async () => {
    const setEnabled = vi.fn().mockResolvedValue(false)
    const settingsRef = ref({ status: 'ready' as const, writable: true, value: { enabled: true } })
    const host = mountVue(() =>
      h(SettingsRow, {
        useCardSettings: () => settingsRef as never,
        setEnabled,
        t: (key: string) => key,
      } as never),
    )

    const toggle = host.querySelector('button[role="switch"]') as HTMLButtonElement
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    toggle.click()
    await new Promise(resolve => setTimeout(resolve, 0))
    await nextTick()

    expect(setEnabled).toHaveBeenCalledWith(false)
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('settings.error')
  })
})
