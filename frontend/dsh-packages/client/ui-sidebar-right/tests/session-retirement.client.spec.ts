// @vitest-environment jsdom
import { expect, it, vi } from 'vite-plus/test'
import { SlotTestRuntime } from '@deepseek-ai/dsh-client-test-runtime'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { SidebarSessionViews } from '../src/client/session-views.ts'

it('does not report an opening failure when a fast switch releases a pending view', async () => {
  const runtime = await SlotTestRuntime.create()
  const views = new SidebarSessionViews(runtime.sessions)
  const error = vi.spyOn(console, 'error')
  try {
    const a = 'a' as SessionId
    const b = 'b' as SessionId
    await runtime.sessions.add({ id: a })
    await runtime.sessions.add({ id: b })
    views.select(a)
    const first = views.source.getSnapshot()[0]!
    views.select(b)
    await expect(first.reference.ready).rejects.toThrow('is released')
    const current = views.source.getSnapshot()[0]!
    await current.reference.ready
    expect(current.sessionId).toBe(b)
    expect(error).not.toHaveBeenCalled()
  } finally {
    error.mockRestore()
    views.dispose()
    await runtime.dispose()
  }
})
