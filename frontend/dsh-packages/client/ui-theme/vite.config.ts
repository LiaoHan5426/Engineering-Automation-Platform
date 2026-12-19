import { defineConfig } from 'vite-plus'
import { clientBundle } from '@eap/dsh-pack/pack.client'

const configs = clientBundle(import.meta.dirname, ['src/index.ts'], {
  lib: {
    copy: [
      {
        from: 'src/styles/{brand-font.css,montserrat-*.woff2,Montserrat-OFL.txt}',
        to: 'lib/styles',
      },
    ],
  },
})({ env: process.env })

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
