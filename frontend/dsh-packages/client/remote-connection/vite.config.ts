import { defineConfig } from 'vite-plus'
import { clientBundle } from '@eap/dsh-pack/pack.client'

const configs = clientBundle(import.meta.dirname, [])({ env: process.env })
const clientOnly = configs.slice(-1).map((config) => ({ ...config, clean: false }))

export default defineConfig({
  pack: clientOnly,
  run: {
    tasks: {
      stub: {
        command: 'vp pack',
        cache: true,
      },
    },
  },
})
