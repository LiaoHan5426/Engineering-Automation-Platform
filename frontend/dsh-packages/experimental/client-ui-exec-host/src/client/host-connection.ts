/** One execution-host connection attempt owned by the remote workspace action. */
import { onScopeDispose, shallowRef } from 'vue'
import { RemoteError, remoteErrorOf, type RemoteFailure, type RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { ExecHostOptionConnectProgress, ExecHostOptionConnectStage, ExecHostOptionHost } from '../types.ts'

export type ConnectHost = (
  handle: string, signal: AbortSignal, onProgress: (progress: ExecHostOptionConnectProgress) => void,
) => Promise<RemoteResult<void>>

function failed(error: unknown): RemoteResult<void> {
  return { ok: false, error: remoteErrorOf(error) ?? new RemoteError('gateway/internal', String(error), {}) }
}

export function connectStream(open: (handle: string, signal: AbortSignal) => AsyncIterable<ExecHostOptionConnectProgress>): ConnectHost {
  return async (handle, signal, progress) => {
    try {
      for await (const item of open(handle, signal)) {
        signal.throwIfAborted()
        progress(item)
      }
      signal.throwIfAborted()
      return { ok: true, value: undefined }
    } catch (error) {
      return failed(error)
    }
  }
}

export interface Opening {
  readonly host: ExecHostOptionHost
  readonly stage?: ExecHostOptionConnectStage
  readonly logs: readonly string[]
  readonly failure?: RemoteFailure
}

const DIALOG_DELAY_MS = 180
const MAX_LOG_LINES = 200

export function useHostConnection(connect: ConnectHost, onConnected: (host: ExecHostOptionHost) => void) {
  const opening = shallowRef<Opening>()
  let active: AbortController | undefined
  let reveal: number | undefined
  function cancel() {
    window.clearTimeout(reveal)
    const previous = active
    active = undefined
    opening.value = undefined
    previous?.abort()
  }
  onScopeDispose(cancel)

  async function run(host: ExecHostOptionHost, visible: boolean) {
    cancel()
    const attempt = new AbortController()
    active = attempt
    let view: Opening = { host, logs: [] }
    if (visible) opening.value = view
    else reveal = window.setTimeout(() => {
      if (active === attempt) opening.value = view
    }, DIALOG_DELAY_MS)
    let result: RemoteResult<void>
    try {
      result = await connect(host.handle, attempt.signal, progress => {
        if (active !== attempt) return
        view = progress.kind === 'stage'
          ? { ...view, stage: progress.stage }
          : { ...view, logs: [...view.logs, progress.line].slice(-MAX_LOG_LINES) }
        if (opening.value) opening.value = view
      })
    } catch (error) {
      if (active !== attempt) return
      result = failed(error)
    }
    if (active !== attempt) return
    active = undefined
    window.clearTimeout(reveal)
    if (!result.ok) {
      opening.value = { ...view, failure: result.error }
      return
    }
    opening.value = undefined
    onConnected(host)
  }
  return {
    opening, cancel,
    start(host: ExecHostOptionHost) { void run(host, false) },
    retry() { if (opening.value?.failure) void run(opening.value.host, true) },
  }
}
