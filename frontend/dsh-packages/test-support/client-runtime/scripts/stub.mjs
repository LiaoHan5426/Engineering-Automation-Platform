// Workspace consumers resolve this package through its `types` entry, but no
// build runs on install. Point that entry at the sources instead of emitting
// declarations: a program over src would also emit for every workspace file
// it reaches through path aliases.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const typesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'types')
mkdirSync(typesDir, { recursive: true })
writeFileSync(join(typesDir, 'index.d.ts'), "export * from '../../src/index.ts'\n")
