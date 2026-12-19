import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface TypertRemoteMap {
    'pluginRegistryProbe/fastest': () => Promise<RemoteResult<string | null>>
  }

  interface TypertRemoteNamespaceMap {
    pluginRegistryProbe: {
      fastest: () => Promise<RemoteResult<string | null>>
    }
  }
}
