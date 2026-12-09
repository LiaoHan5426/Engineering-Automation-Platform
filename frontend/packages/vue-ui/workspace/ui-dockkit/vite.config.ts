import { defineConfig } from 'vite-plus'
import { staticLinked } from '../../../client/pack.client.ts'

export default defineConfig({
  pack: staticLinked(
    import.meta.dirname,
    ['lib/types/index.js'],
  )({ env: process.env })
})
