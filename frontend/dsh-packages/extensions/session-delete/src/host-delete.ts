/** Host-side permanent Session deletion: detach from Workspaces and delete on-disk JSONL + cache. */

import { readdir, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join, resolve } from 'node:path'

/** Minimal Workspace entity surface consumed by deletion. */
export interface WorkspaceLike {
  readonly id: string
  readonly sessionIds: readonly string[]
  detachSession(sessionId: string): Promise<void>
}

/** Minimal WorkspaceRegistry surface consumed by deletion. */
export interface WorkspaceRegistryLike {
  list(): readonly WorkspaceLike[]
  readonly archivedSessionIds?: readonly string[]
  readonly pinnedSessionIds?: readonly string[]
  archiveSession?(sessionId: string, options?: { readonly stopActivity?: boolean }): Promise<void>
  unpinSession?(sessionId: string): Promise<void>
}

/** Result of deleting one Session across Workspaces and disk storage. */
export interface DeleteSessionResult {
  readonly ok: true
  readonly sessionId: string
  readonly detachedWorkspaces: readonly string[]
  readonly deletedPaths: readonly string[]
}

/** Reject empty IDs or anything that could escape `$DSH_HOME/sessions/<workspace>/`. */
export function isSafeSessionId(sessionId: string): boolean {
  if (sessionId.length === 0 || sessionId.length > 256) return false
  if (sessionId === '.' || sessionId === '..') return false
  if (sessionId.includes('/') || sessionId.includes('\\') || sessionId.includes('\0')) return false
  return basename(sessionId) === sessionId
}

/** Resolve the active DSH_HOME directory using the same fallback as DSH Host packages. */
export function resolveDshHome(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.DSH_HOME?.trim()
  return configured !== undefined && configured.length > 0 ? resolve(configured) : join(homedir(), '.dsh')
}

/**
 * Remove a Session from every Workspace that accounts for it, clear any archive/pin marker,
 * delete its on-disk JSONL directory under `$DSH_HOME/sessions/<workspace>/<sessionId>`,
 * and remove its projection cache file under `$DSH_HOME/storages/session_projcache/sessions/<sessionId>.json`.
 */
export async function deleteSessionCompletely(
  sessionId: string,
  options: {
    readonly dshHome: string
    readonly workspaceRegistry?: WorkspaceRegistryLike
  },
): Promise<DeleteSessionResult> {
  if (!isSafeSessionId(sessionId)) {
    throw new Error('Invalid sessionId')
  }

  const detachedWorkspaces: string[] = []
  const registry = options.workspaceRegistry
  if (registry !== undefined) {
    // Archive first so any live in-memory session record is hidden from the sidebar
    // ("未分组") immediately while the Host session list awaits its next reload.
    if (!registry.archivedSessionIds?.includes(sessionId) && registry.archiveSession !== undefined) {
      await registry.archiveSession(sessionId, { stopActivity: true }).catch(() => {})
    }
    if (registry.pinnedSessionIds?.includes(sessionId) && registry.unpinSession !== undefined) {
      await registry.unpinSession(sessionId)
    }
    for (const workspace of registry.list()) {
      if (workspace.sessionIds.includes(sessionId)) {
        await workspace.detachSession(sessionId)
        detachedWorkspaces.push(workspace.id)
      }
    }
  }

  const deletedPaths: string[] = []
  const sessionsRoot = join(options.dshHome, 'sessions')
  try {
    const workspaceDirs = await readdir(sessionsRoot, { withFileTypes: true })
    for (const entry of workspaceDirs) {
      if (!entry.isDirectory()) continue
      const candidateDir = join(sessionsRoot, entry.name, sessionId)
      const siblingEntries = await readdir(join(sessionsRoot, entry.name)).catch(() => [] as string[])
      if (siblingEntries.includes(sessionId)) {
        await rm(candidateDir, { recursive: true, force: true })
        deletedPaths.push(candidateDir)
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error
  }

  const projCacheFile = join(options.dshHome, 'storages', 'session_projcache', 'sessions', `${sessionId}.json`)
  try {
    const cacheDirEntries = await readdir(join(options.dshHome, 'storages', 'session_projcache', 'sessions'))
    if (cacheDirEntries.includes(`${sessionId}.json`)) {
      await rm(projCacheFile, { force: true })
      deletedPaths.push(projCacheFile)
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') throw error
  }

  return {
    ok: true,
    sessionId,
    detachedWorkspaces,
    deletedPaths,
  }
}
