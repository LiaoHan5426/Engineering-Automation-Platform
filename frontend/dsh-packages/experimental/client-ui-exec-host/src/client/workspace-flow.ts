/** A connected host's directory browser and the handoff to the workspace header. */
import { onScopeDispose, shallowRef, watch } from 'vue'
import { HarnessError } from '@deepseek-ai/dsh-error'
import { remoteErrorOf, type RemoteFailure, type RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ExecHostOptionHost, ExecHostOptionListing, ExecHostOptionWorkspace } from '../types.ts'
import type { NS } from './locales.ts'

export interface DirectoryCalls {
  listDirectories(handle: string, path?: string, signal?: AbortSignal): Promise<RemoteResult<ExecHostOptionListing>>
  createWorkspace(handle: string, cwd: string): Promise<RemoteResult<ExecHostOptionWorkspace>>
}
interface Owner extends DirectoryCalls {
  busy: boolean
  adopt(path: string): Promise<boolean>
  t: PropsLocale<typeof NS>['t']
}

export function useWorkspaceFlow(props: Owner, end: () => void) {
  const selected = shallowRef<ExecHostOptionHost>()
  const adding = shallowRef(false)
  const notice = shallowRef<string>()
  let failed: { handle: string; path: string } | undefined
  let resume: (() => void) | undefined
  let generation = 0
  watch(() => props.busy, busy => { if (!busy) resume?.() })
  function leave(message?: string) {
    generation++
    selected.value = undefined
    adding.value = false
    notice.value = message
    resume?.()
    resume = undefined
  }
  onScopeDispose(() => leave())
  function enter(host: ExecHostOptionHost) {
    leave()
    if (failed?.handle !== host.handle) failed = undefined
    selected.value = host
  }
  function explain(error: RemoteFailure | undefined, host: string) {
    if (error?.code === 'execHostOption/not-a-directory') return props.t('missingDirectory', { path: error.details.path })
    if (error?.code === 'execHostOption/unknown-host') return props.t('hostUnavailable', { host })
    if (error?.code === 'execHostOption/unavailable' && error.details.reason) return props.t(error.details.reason, { host })
    return undefined
  }
  async function listDirectory(path?: string, signal?: AbortSignal) {
    const host = selected.value
    const current = generation
    signal?.throwIfAborted()
    if (!host) throw new HarnessError('No execution host selected', 'EXEC_HOST_DIRECTORY_READ_FAILED')
    const requested = path ?? failed?.path
    try {
      const result = await props.listDirectories(host.handle, requested, signal)
      signal?.throwIfAborted()
      if (generation !== current) throw new DOMException('Closed', 'AbortError')
      if (!result.ok) throw result.error
      const { path: folder, home, crumbs, directories: entries, truncated } = result.value
      return { path: folder, home, crumbs, entries, truncated }
    } catch (error) {
      signal?.throwIfAborted()
      if (generation !== current) throw error
      const name = host.displayName
      const message = explain(remoteErrorOf(error), name) ?? (requested === undefined
        ? props.t('hostReadFailed', { host: name }) : props.t('directoryReadFailed', { path: requested, host: name }))
      if (path === undefined) { failed = undefined; leave(message) }
      throw new HarnessError(message, 'EXEC_HOST_DIRECTORY_READ_FAILED', { cause: error })
    }
  }
  async function openDirectory(path: string) {
    const host = selected.value
    if (!host || adding.value || props.busy) return
    adding.value = true
    const current = generation
    try {
      const answer = await props.createWorkspace(host.handle, path)
      if (generation !== current) return
      if (!answer.ok) throw answer.error
      while (props.busy && current === generation) await new Promise<void>(resolve => { resume = resolve })
      if (generation !== current) return
      await props.adopt(answer.value.path)
    } catch (error) {
      if (generation !== current) return
      failed = { handle: host.handle, path }
      const failure = remoteErrorOf(error)
      leave(explain(failure, host.displayName) ?? props.t(failure?.code === 'execHostOption/workspace-failed'
        ? 'workspaceLocalFailed' : 'workspaceFailed', { host: host.displayName, path }))
      return
    }
    if (current === generation) { leave(); end() }
  }
  return { selected, adding, notice, enter, listDirectory, openDirectory, dismiss() { failed = undefined; leave() } }
}
