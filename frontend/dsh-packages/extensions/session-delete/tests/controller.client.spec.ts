// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { SessionDeleteController } from '../src/client/controller.ts'

afterEach(() => {
  vi.useRealTimers()
})

describe('SessionDeleteController', () => {
  it('requests, confirms, clears modal, and auto-dismisses notice on success', async () => {
    vi.useFakeTimers()
    const fetcher = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, sessionId: 's-1' }), { status: 200 }),
    )
    const controller = new SessionDeleteController(fetcher)
    controller.request({ sessionId: 's-1', displayTitle: 'Demo' })
    expect(controller.store.getSnapshot().target).toEqual({ sessionId: 's-1', displayTitle: 'Demo' })

    const ok = await controller.confirm()
    expect(ok).toBe(true)
    expect(fetcher).toHaveBeenCalledWith('api/session.delete', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ sessionId: 's-1' }),
    }))
    expect(controller.store.getSnapshot()).toEqual({
      target: null,
      deleting: false,
      error: null,
      lastDeletedSessionId: 's-1',
    })

    vi.advanceTimersByTime(3000)
    expect(controller.store.getSnapshot().lastDeletedSessionId).toBeNull()
    controller.dispose()
  })

  it('keeps dialog open and records error when server rejects deletion', async () => {
    const fetcher = vi.fn(async () =>
      new Response(JSON.stringify({ ok: false, error: 'busy' }), { status: 409 }),
    )
    const controller = new SessionDeleteController(fetcher)
    controller.request({ sessionId: 's-2', displayTitle: 'Active' })

    const ok = await controller.confirm()
    expect(ok).toBe(false)
    expect(controller.store.getSnapshot().target?.sessionId).toBe('s-2')
    expect(controller.store.getSnapshot().deleting).toBe(false)
    expect(controller.store.getSnapshot().error).toBe('busy')
    controller.dispose()
  })

  it('ignores cancel while a delete request is in flight', async () => {
    let resolveFetch!: (value: Response) => void
    const fetcher = vi.fn(
      () => new Promise<Response>((resolve) => { resolveFetch = resolve }),
    )
    const controller = new SessionDeleteController(fetcher)
    controller.request({ sessionId: 's-3', displayTitle: 'Pending' })
    const promise = controller.confirm()

    controller.cancel()
    expect(controller.store.getSnapshot().target?.sessionId).toBe('s-3')

    resolveFetch(new Response(JSON.stringify({ ok: true }), { status: 200 }))
    expect(await promise).toBe(true)
    controller.dispose()
  })
})
