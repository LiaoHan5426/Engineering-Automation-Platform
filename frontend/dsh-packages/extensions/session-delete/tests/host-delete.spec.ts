import { mkdtemp, mkdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import {
  deleteSessionCompletely,
  isSafeSessionId,
  type WorkspaceRegistryLike,
} from '../src/host-delete.ts'

const tempDirs: string[] = []

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir !== undefined) await rm(dir, { recursive: true, force: true })
  }
})

async function makeTempHome(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-session-delete-'))
  tempDirs.push(dir)
  return dir
}

describe('isSafeSessionId', () => {
  it('accepts normal session ids and rejects traversal or empty values', () => {
    expect(isSafeSessionId('session-acdde10e-da70-423e-bb8a-db9255dfd6dc')).toBe(true)
    expect(isSafeSessionId('')).toBe(false)
    expect(isSafeSessionId('.')).toBe(false)
    expect(isSafeSessionId('..')).toBe(false)
    expect(isSafeSessionId('../secret')).toBe(false)
    expect(isSafeSessionId('a/b')).toBe(false)
    expect(isSafeSessionId('a\\b')).toBe(false)
  })
})

describe('deleteSessionCompletely', () => {
  it('detaches from workspaces, clears pin/archive, and removes JSONL + projcache on disk', async () => {
    const dshHome = await makeTempHome()
    const sessionId = 'session-test-123'
    const sessionDir = join(dshHome, 'sessions', '--workspace-a--', sessionId)
    const siblingDir = join(dshHome, 'sessions', '--workspace-a--', 'session-keep')
    const cacheDir = join(dshHome, 'storages', 'session_projcache', 'sessions')
    const cacheFile = join(cacheDir, `${sessionId}.json`)
    const keepCacheFile = join(cacheDir, 'session-keep.json')

    await mkdir(sessionDir, { recursive: true })
    await mkdir(siblingDir, { recursive: true })
    await mkdir(cacheDir, { recursive: true })
    await writeFile(join(sessionDir, 'session.jsonl'), '{"type":"header"}\n')
    await writeFile(join(siblingDir, 'session.jsonl'), '{"type":"header"}\n')
    await writeFile(cacheFile, '{}')
    await writeFile(keepCacheFile, '{}')

    const detachSession = vi.fn(async () => {})
    const unpinSession = vi.fn(async () => {})
    const archiveSession = vi.fn(async () => {})
    const workspaceRegistry: WorkspaceRegistryLike = {
      list: () => [
        { id: 'ws-1', sessionIds: [sessionId, 'session-keep'], detachSession },
        { id: 'ws-2', sessionIds: ['session-other'], detachSession: vi.fn(async () => {}) },
      ],
      pinnedSessionIds: [sessionId],
      archivedSessionIds: [],
      archiveSession,
      unpinSession,
    }

    const result = await deleteSessionCompletely(sessionId, { dshHome, workspaceRegistry })

    expect(result.ok).toBe(true)
    expect(result.detachedWorkspaces).toEqual(['ws-1'])
    expect(archiveSession).toHaveBeenCalledWith(sessionId, { stopActivity: true })
    expect(detachSession).toHaveBeenCalledWith(sessionId)
    expect(unpinSession).toHaveBeenCalledWith(sessionId)
    expect(result.deletedPaths).toContain(sessionDir)
    expect(result.deletedPaths).toContain(cacheFile)

    await expect(stat(sessionDir)).rejects.toThrow()
    await expect(stat(cacheFile)).rejects.toThrow()
    expect((await stat(siblingDir)).isDirectory()).toBe(true)
    expect((await stat(keepCacheFile)).isFile()).toBe(true)
  })

  it('rejects unsafe session ids before touching workspace or disk', async () => {
    const dshHome = await makeTempHome()
    const detachSession = vi.fn(async () => {})
    await expect(
      deleteSessionCompletely('../escape', {
        dshHome,
        workspaceRegistry: { list: () => [{ id: 'ws-1', sessionIds: [], detachSession }] },
      }),
    ).rejects.toThrow('Invalid sessionId')
    expect(detachSession).not.toHaveBeenCalled()
  })

  it('is idempotent when session files and workspace entries are already gone', async () => {
    const dshHome = await makeTempHome()
    const result = await deleteSessionCompletely('session-missing', { dshHome })
    expect(result).toEqual({
      ok: true,
      sessionId: 'session-missing',
      detachedWorkspaces: [],
      deletedPaths: [],
    })
  })
})
