// @vitest-environment jsdom
/** The optional preview consumer mounts through the slot declaration and owns no capture. */
import { h } from 'vue'
import { Context } from '@deepseek-ai/cordis'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer-vue/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { afterEach, expect, it, vi } from 'vite-plus/test'
import { cleanup, render } from '../../../test-support/client-runtime/src/vue-test.ts'
import * as client from '../src/client/index.ts'
import { Pointer } from '../src/client/Pointer.tsx'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('waits for the preview slot and follows its withdrawal, redeclaration and plugin disposal', async () => {
  const ctx = new Context()
  try {
    await ctx.plugin(SlotRegistry)
    const plugin = ctx.plugin(client)
    await plugin
    const declare = () =>
      ctx.slots.register(
        {
          name: 'root',
          children: {
            'app-cast.overlay': { kind: 'keyed', scope: 'root' },
          },
        } as never,
        () => null,
      )
    const remove = declare()
    const entries = () => ctx.slots.entries('app-cast.overlay')
    expect(entries()[0]?.component).toBe(Pointer)
    expect(entries()[0]?.options.key).toBe('cua-pointer')
    remove()
    declare()
    expect(entries()).toHaveLength(1)
    await plugin.dispose()
    expect(entries()).toHaveLength(0)
  } finally {
    await ctx.fiber.dispose()
  }
})

function props(update = {}): PropsRuntime<'app-cast.overlay'> {
  return {
    data: {
      sequence: 1,
      startedAt: Date.now(),
      x: 50,
      y: 10,
      fromX: 10,
      fromY: 5,
      toX: 50,
      toY: 10,
      travelMs: 300,
      clicks: 0,
      dragMs: 0,
      holdMs: 0,
      reducedMotion: false,
      ...update,
    },
    width: 200,
    height: 100,
    frameRate: 15,
  } as PropsRuntime<'app-cast.overlay'>
}

it('keeps an action mounted across resizes, restarts identical clicks and rejects malformed data', async () => {
  const view = render(h(Pointer, props()))
  const element = () => view.container.firstElementChild as HTMLElement | null
  const first = element()!
  expect(first.style.getPropertyValue('--at')).toBe('translate(25%, 10%)')
  expect(first.style.getPropertyValue('--from')).toBe('translate(5%, 5%)')
  expect(first.style.getPropertyValue('--travel')).toBe('300ms')
  const click = props({ clicks: 2, sequence: 2 })
  await view.rerender(h(Pointer, click))
  const tapped = element()!
  expect(tapped.querySelectorAll('span')).toHaveLength(3)
  await view.rerender(h(Pointer, { ...click, width: 100 }))
  expect(element()).toBe(tapped)
  expect(tapped.style.getPropertyValue('--at')).toBe('translate(50%, 10%)')
  await view.rerender(h(Pointer, props({ clicks: 2, sequence: 3 })))
  expect(element()).not.toBe(tapped)
  await view.rerender(h(Pointer, props({ travelMs: -1 })))
  expect(element()).toBeNull()
})

it('places a drag at its destination with a static trace when motion is reduced', () => {
  const view = render(
    h(Pointer, props({ toX: 100, toY: 60, clicks: 1, dragMs: 500, reducedMotion: true })),
  )
  const root = view.container.firstElementChild as HTMLElement
  expect(root.style.getPropertyValue('--delta')).toBe('translate(25%, 50%)')
  expect(root.style.getPropertyValue('--drag')).toBe('500ms')
  expect(root.querySelector('line')?.getAttribute('y2')).toBe('60')
  expect(root.dataset.static).toBe('true')
})

it('joins the active interval once and leaves the CSS clock running across geometry changes', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(500)
  const data = props({ startedAt: 450, toX: 120, toY: 50, clicks: 1, dragMs: 500 })
  const view = render(h(Pointer, data))
  const style = () => (view.container.firstElementChild as HTMLElement).style
  expect(style().getPropertyValue('--begin')).toBe('-50ms')
  expect(style().getPropertyValue('--drag')).toBe('500ms')
  vi.advanceTimersByTime(100)
  await view.rerender(h(Pointer, { ...data, width: 100 }))
  expect(style().getPropertyValue('--begin')).toBe('-50ms')
  expect(vi.getTimerCount()).toBe(0)
})

it.each([
  { clicks: 1, holdMs: 0 },
  { clicks: 1, holdMs: 5000 },
  { clicks: 2, holdMs: 0 },
  { clicks: 2, holdMs: 800 },
])('passes the full $holdMs ms hold and $clicks press(es) to CSS', ({ clicks, holdMs }) => {
  const view = render(h(Pointer, props({ clicks, holdMs })))
  const root = view.container.firstElementChild as HTMLElement
  const tip = root.querySelector('[data-pressed]')
  expect(tip?.hasAttribute('data-double')).toBe(clicks === 2)
  expect(root.querySelectorAll('span')).toHaveLength(clicks + 1)
  expect(root.style.getPropertyValue('--hold')).toBe(`${holdMs}ms`)
})
