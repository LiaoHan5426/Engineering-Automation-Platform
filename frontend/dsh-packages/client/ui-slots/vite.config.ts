import { defineConfig } from 'vite-plus'
import { clientBundle } from '@eap/dsh-pack/pack.client'

export default defineConfig({
  pack: clientBundle(import.meta.dirname, ['lib/types/index.js'])({ env: process.env }),
  run: {
    tasks: {
      stub: {
        command: 'vp pack',
        cache: true,
      },
    },
  },
})
