import { defineConfig } from 'vite-plus'
import { clientBundle } from '@eap/dsh-pack/pack.client'

const configs = clientBundle(import.meta.dirname, ['src/index.js'])({ env: process.env })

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
