import { defineConfig } from 'vite-plus'
import { clientBundle } from '@eap/dsh-pack/pack.client'

const configs = clientBundle(import.meta.dirname, [
  'src/index.ts',
  'src/runtime-group.ts',
  'src/remote-types.ts',
  'src/api.ts',
  'src/bridge.ts',
  'src/native-client.ts',
  'src/protocol.ts',
  'src/config.ts',
  'src/native-schema.ts',
  'src/native-build.ts',
  'src/guidance.ts',
])({ env: process.env })

export default defineConfig({
  pack: configs,
  run: {
    tasks: {
      stub: {
        command: 'vp pack',
        cache: true,
      },
    },
  },
})
