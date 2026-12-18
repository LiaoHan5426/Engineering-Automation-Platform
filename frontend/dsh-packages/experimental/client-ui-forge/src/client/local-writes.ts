/** The writes the changes view makes to local changes: their requests, their one confirmation, and their notices. */
import { computed, ref } from 'vue'
import type { ComputedRef } from 'vue'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { ForgeDiffFile, ForgeLocalWrite, ForgeLocalWriteResult } from '../types.ts'
import type { ForgePanelKey } from './locales.ts'
import type { NoticeOptions } from './source.ts'

export type LocalWriteKind = 'stage' | 'unstage' | 'restore'

export interface LocalWritesDeps {
  readonly localWrite: (write: ForgeLocalWrite) => Promise<RemoteResult<ForgeLocalWriteResult>>
  readonly report: (key: ForgePanelKey, options?: NoticeOptions) => void
  readonly reread: () => void
  readonly rereading: boolean
}

export interface LocalWrites {
  readonly writing: ComputedRef<boolean>
  readonly restoring: ComputedRef<{ readonly file: ForgeDiffFile; readonly confirm: () => void; readonly cancel: () => void } | null>
  readonly write: (kind: LocalWriteKind, files: readonly ForgeDiffFile[]) => void
}

const REFUSED: Readonly<Record<string, ForgePanelKey>> = {
  'forgePanel/local-stale': 'toast.writeStale',
  'forgePanel/local-path-replaced': 'toast.writeReplaced',
}

function pathsOf(files: readonly ForgeDiffFile[]): string[] {
  return files.flatMap(file => file.previousPath === null ? [file.path] : [file.previousPath, file.path])
}

export function writeRequest(kind: LocalWriteKind, files: readonly ForgeDiffFile[]): ForgeLocalWrite {
  if (kind === 'unstage') return { kind, paths: pathsOf(files) }
  return { kind, files: files.map(file => ({ path: file.path, digest: file.digest })) }
}

function nameOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

/**
 * Hold the writes of one changes view.
 */
export function useLocalWrites(deps: () => LocalWritesDeps): LocalWrites {
  const writingFlag = ref(false)
  const asked = ref<ForgeDiffFile | null>(null)
  let busy = false

  const send = (request: ForgeLocalWrite, settled: (result: RemoteResult<ForgeLocalWriteResult>) => void): void => {
    busy = true
    writingFlag.value = true
    void deps().localWrite(request).then((result) => {
      busy = false
      writingFlag.value = false
      deps().reread()
      settled(result)
    })
  }
  const undo = (tree: string, paths: readonly string[]): void => {
    if (busy) {
      deps().report('toast.undoFailed')
      return
    }
    send({ kind: 'reindex', tree, paths }, (result) => { if (!result.ok) deps().report('toast.undoFailed') })
  }
  const start = (kind: LocalWriteKind, files: readonly ForgeDiffFile[], first: ForgeDiffFile): void => {
    send(writeRequest(kind, files), (result) => {
      const { report } = deps()
      if (!result.ok) {
        report(REFUSED[result.error.code] ?? 'toast.writeFailed', { params: { message: result.error.message } })
        return
      }
      const name = nameOf(first.path)
      if (kind === 'restore') {
        report(first.untracked ? 'toast.fileDeleted' : 'toast.fileRestored', { tone: 'success', params: { name } })
        return
      }
      const one = files.length === 1
      const key = kind === 'stage' ? one ? 'toast.staged' : 'toast.stagedMany' : one ? 'toast.unstaged' : 'toast.unstagedMany'
      const tree = result.value.undo
      const paths = pathsOf(files)
      report(key, { tone: 'success', params: { name, count: files.length }, ...(tree === null ? {} : { undo: () => { undo(tree, paths) } }) })
    })
  }

  const writing = computed(() => writingFlag.value || deps().rereading)
  const restoring = computed(() => {
    const file = asked.value
    if (file === null) return null
    return {
      file,
      confirm: () => {
        asked.value = null
        start('restore', [file], file)
      },
      cancel: () => { asked.value = null },
    }
  })

  return {
    writing,
    restoring,
    write: (kind, files) => {
      const [first] = files
      if (busy || deps().rereading || first === undefined) return
      if (kind === 'restore') asked.value = first
      else start(kind, files, first)
    },
  }
}
