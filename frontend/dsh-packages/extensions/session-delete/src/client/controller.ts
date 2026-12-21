/** Client-side state controller for confirming and executing permanent Session deletion. */

import { createSnapshotStore, type SnapshotStore } from '@deepseek-ai/dsh-client-store'
import { SESSION_DELETE_ROUTE } from '../routes.ts'

export interface DeleteSessionTarget {
  readonly sessionId: string
  readonly displayTitle: string
}

export interface SessionDeleteState {
  readonly target: DeleteSessionTarget | null
  readonly deleting: boolean
  readonly error: string | null
  readonly lastDeletedSessionId: string | null
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>

/** Coordinates the delete confirmation modal and the `POST /api/session.delete` request. */
export class SessionDeleteController {
  readonly store: SnapshotStore<SessionDeleteState> = createSnapshotStore<SessionDeleteState>({
    target: null,
    deleting: false,
    error: null,
    lastDeletedSessionId: null,
  })

  private noticeTimer: ReturnType<typeof setTimeout> | undefined

  constructor(private readonly fetcher: Fetcher = (input, init) => fetch(input, init)) {}

  request(target: DeleteSessionTarget): void {
    if (this.store.getSnapshot().deleting) return
    this.store.update((state) => {
      state.target = target
      state.error = null
    })
  }

  cancel(): void {
    if (this.store.getSnapshot().deleting) return
    this.store.update((state) => {
      state.target = null
      state.error = null
    })
  }

  dismissNotice(): void {
    if (this.noticeTimer !== undefined) {
      clearTimeout(this.noticeTimer)
      this.noticeTimer = undefined
    }
    this.store.update((state) => {
      state.lastDeletedSessionId = null
    })
  }

  async confirm(): Promise<boolean> {
    const snapshot = this.store.getSnapshot()
    const target = snapshot.target
    if (target === null || snapshot.deleting) return false
    this.store.update((state) => {
      state.deleting = true
      state.error = null
    })
    try {
      const response = await this.fetcher(SESSION_DELETE_ROUTE, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: target.sessionId }),
      })
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: unknown } | null
        const message = typeof payload?.error === 'string' && payload.error.length > 0
          ? payload.error
          : `HTTP ${String(response.status)}`
        this.store.update((state) => {
          state.deleting = false
          state.error = message
        })
        return false
      }
      this.store.update((state) => {
        state.target = null
        state.deleting = false
        state.error = null
        state.lastDeletedSessionId = target.sessionId
      })
      if (this.noticeTimer !== undefined) clearTimeout(this.noticeTimer)
      this.noticeTimer = setTimeout(() => {
        this.noticeTimer = undefined
        this.store.update((state) => {
          if (state.lastDeletedSessionId === target.sessionId) {
            state.lastDeletedSessionId = null
          }
        })
      }, 3000)
      return true
    } catch (error) {
      this.store.update((state) => {
        state.deleting = false
        state.error = error instanceof Error ? error.message : 'Network error'
      })
      return false
    }
  }

  dispose(): void {
    if (this.noticeTimer !== undefined) {
      clearTimeout(this.noticeTimer)
      this.noticeTimer = undefined
    }
  }
}
