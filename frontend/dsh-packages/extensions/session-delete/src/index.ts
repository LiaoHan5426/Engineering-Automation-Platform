/** Host plugin registering the authenticated `POST /api/session.delete` endpoint. */

import type { Context } from '@deepseek-ai/cordis'
import {
  deleteSessionCompletely,
  isSafeSessionId,
  resolveDshHome,
  type WorkspaceRegistryLike,
} from './host-delete.ts'
import { SESSION_DELETE_PATH } from './routes.ts'

export {
  deleteSessionCompletely,
  isSafeSessionId,
  resolveDshHome,
  type DeleteSessionResult,
  type WorkspaceLike,
  type WorkspaceRegistryLike,
} from './host-delete.ts'
export { SESSION_DELETE_PATH, SESSION_DELETE_ROUTE } from './routes.ts'

export const name = 'session-delete'
export const inject = ['connection']

interface FetchConnection {
  readonly fetch: {
    register(route: {
      readonly path: string
      readonly methods: readonly ('POST')[]
      readonly requestBody: 'buffered'
      readonly fetch: (request: Request) => Promise<Response>
    }): () => Promise<void>
  }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

/** Register `POST /api/session.delete` on the Host connection carrier. */
export function apply(ctx: Context): void {
  const connection = Reflect.get(ctx, 'connection') as FetchConnection
  const unregister = connection.fetch.register({
    path: SESSION_DELETE_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      if (request.method !== 'POST') return json(405, { ok: false, error: 'Method Not Allowed' })
      let payload: unknown
      try {
        payload = await request.json()
      } catch {
        return json(400, { ok: false, error: 'Invalid JSON body' })
      }
      const sessionId =
        typeof payload === 'object' && payload !== null && 'sessionId' in payload
          ? (payload as { sessionId?: unknown }).sessionId
          : undefined
      if (typeof sessionId !== 'string' || !isSafeSessionId(sessionId)) {
        return json(400, { ok: false, error: 'Invalid sessionId' })
      }
      try {
        const workspaceRegistry = ctx.get('workspaceRegistry') as unknown as WorkspaceRegistryLike | undefined
        const result = await deleteSessionCompletely(sessionId, {
          dshHome: resolveDshHome(),
          workspaceRegistry,
        })
        return json(200, result)
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to delete session'
        return json(500, { ok: false, error: message })
      }
    },
  })
  ctx.effect(() => unregister, 'session-delete: route')
}
