import type { RemoteResult, TypertRemoteInfo, TypertRemoteMethod } from '@deepseek-ai/dsh-typert-protocol'
import type {
  PairingDecision,
  PairingDecisionResult,
  PairingRequestId,
  PairingRequestsValue,
} from '../pairing-types.ts'
import type {
  RemoteConnectionStatus,
  RemoteLoginId,
  RemoteLoginState,
  RemoteLoginTicket,
} from '../types.ts'

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface TypertRemoteMap {
    'remoteConnection/status': (id: RemoteLoginId | null) => Promise<RemoteResult<RemoteConnectionStatus>>
    'remoteConnection/create': () => Promise<RemoteResult<RemoteLoginTicket>>
    'remoteConnection/loginUrl': () => Promise<RemoteResult<string>>
    'remoteConnection/cancel': (id: RemoteLoginId) => Promise<RemoteResult<RemoteLoginState>>
    'remoteConnection/pairingRequests': (signal?: AbortSignal) => Promise<RemoteResult<PairingRequestsValue>>
    'remoteConnection/decidePairing': (
      id: PairingRequestId,
      decision: PairingDecision,
      signal?: AbortSignal,
    ) => Promise<RemoteResult<PairingDecisionResult>>
  }

  interface TypertRemoteNamespaceMap {
    remoteConnection: {
      status: (id: RemoteLoginId | null) => Promise<RemoteResult<RemoteConnectionStatus>>
      create: () => Promise<RemoteResult<RemoteLoginTicket>>
      loginUrl: () => Promise<RemoteResult<string>>
      cancel: (id: RemoteLoginId) => Promise<RemoteResult<RemoteLoginState>>
      pairingRequests: (signal?: AbortSignal) => Promise<RemoteResult<PairingRequestsValue>>
      decidePairing: (
        id: PairingRequestId,
        decision: PairingDecision,
        signal?: AbortSignal,
      ) => Promise<RemoteResult<PairingDecisionResult>>
    }
  }
}

export declare const TYPERT_REMOTE: TypertRemoteInfo<{
  readonly 'remoteConnection/status': TypertRemoteMethod<
    { readonly id: RemoteLoginId | null },
    RemoteConnectionStatus
  >
  readonly 'remoteConnection/create': TypertRemoteMethod<Record<string, never>, RemoteLoginTicket>
  readonly 'remoteConnection/loginUrl': TypertRemoteMethod<Record<string, never>, string>
  readonly 'remoteConnection/cancel': TypertRemoteMethod<
    { readonly id: RemoteLoginId },
    RemoteLoginState
  >
  readonly 'remoteConnection/pairingRequests': TypertRemoteMethod<
    Record<string, never>,
    PairingRequestsValue
  >
  readonly 'remoteConnection/decidePairing': TypertRemoteMethod<
    { readonly id: PairingRequestId; readonly decision: PairingDecision },
    PairingDecisionResult
  >
}>

export default TYPERT_REMOTE
