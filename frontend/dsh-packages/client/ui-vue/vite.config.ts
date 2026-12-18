import { defineConfig } from 'vite-plus'
import { clientBundle, staticLinked } from '@eap/dsh-pack/pack.client'

const staticConfigs = staticLinked(
  import.meta.dirname,
  ['lib/types/index.js'],
)({ env: process.env })
const clientConfigs = clientBundle(import.meta.dirname, [])({ env: process.env })
  .slice(-1)
  .map((config) => ({ ...config, clean: false }))

export default defineConfig({
  pack: [...staticConfigs, ...clientConfigs],
  run: {
    tasks: {
      stub: {
        command: 'vp pack',
        cache: true,
      },
    },
  },
})
