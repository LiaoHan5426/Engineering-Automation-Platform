// @vitest-environment jsdom
import { expect, it, vi } from 'vite-plus/test'
import { createApp, h } from 'vue'
import { useGesture, type BeginGesture } from '../src/client/components/pointer.ts'
import css from '../src/client/components/dockkit.module.css'

it('shields embedded pages only for the active gesture and cancels on window blur', () => {
  const reset = vi.fn(), move = vi.fn(), up = vi.fn()
  let begin!: BeginGesture
  const app = createApp({ setup() {
    begin = useGesture(reset)
    return () => h('button')
  } })
  const root = document.createElement('div')
  app.mount(root)
  const start = (id: number) => begin(root, id, { move, up })
  const shields = () => document.body.getElementsByClassName(css.gestureShield!)
  const send = (type: string, pointerId: number) => window.dispatchEvent(Object.assign(new Event(type), { pointerId }))
  try {
    start(1)
    expect(shields()).toHaveLength(1)
    send('pointercancel', 2)
    send('pointerup', 2)
    expect(shields()).toHaveLength(1)
    window.dispatchEvent(new Event('blur'))
    expect(shields()).toHaveLength(0)
    send('pointermove', 1)
    send('pointerup', 1)
    expect(move).not.toHaveBeenCalled()
    expect(up).not.toHaveBeenCalled()
    expect(reset).toHaveBeenCalledOnce()
    start(3)
    start(4)
    expect(shields()).toHaveLength(1)
    send('pointercancel', 4)
    expect(shields()).toHaveLength(0)
    start(5)
    send('pointerup', 5)
    expect(up).toHaveBeenCalledOnce()
    expect(shields()).toHaveLength(0)
    start(6)
  } finally { app.unmount() }
  expect(shields()).toHaveLength(0)
  send('pointerup', 6)
  expect(up).toHaveBeenCalledOnce()
})
