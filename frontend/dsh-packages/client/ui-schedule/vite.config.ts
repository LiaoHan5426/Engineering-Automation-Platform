import { defineConfig } from 'vite-plus'
import { clientBundle } from '@eap/dsh-pack/pack.client'

const configs = clientBundle(import.meta.dirname, [])({ env: process.env }).map((cfg) => ({
  ...cfg,
  alias: { ...cfg.alias, rrule: 'rrule/dist/es5/rrule.js' },
}))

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
