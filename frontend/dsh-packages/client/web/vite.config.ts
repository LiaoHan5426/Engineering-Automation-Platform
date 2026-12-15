import { defineConfig } from 'vite-plus'
import { clientShell } from '@eap/dsh-pack/pack.client'

export default defineConfig({
  pack: clientShell(
    import.meta.dirname,
    ['lib/types/index.js', 'lib/types/apply-injections.js'],
  )({ env: process.env }),
  run: {
    tasks: {
      stub: {
        command: 'vp pack',
        cache: true,
      },
    },
  },
})
