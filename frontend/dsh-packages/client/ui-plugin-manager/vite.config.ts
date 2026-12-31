import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { defineConfig } from 'vite-plus'
import { clientBundle } from '@eap/dsh-pack/pack.client'

interface OfficialPreviewEntry {
  readonly default?: true
  readonly zh?: true
}

function recordPreview(pkgDir: string, found: Map<string, OfficialPreviewEntry>, release?: string): void {
  const manifestPath = join(pkgDir, 'package.json')
  if (!existsSync(manifestPath)) return
  const hasDefault = existsSync(join(pkgDir, 'docs', 'preview.svg'))
  const hasZh = existsSync(join(pkgDir, 'docs', 'preview.zh.svg'))
  if (!hasDefault && !hasZh) return
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { name?: unknown, version?: string }
  if (release && manifest.version !== release) return
  if (typeof manifest.name !== 'string') return
  const prev = found.get(manifest.name)
  found.set(manifest.name, {
    ...(prev?.default || hasDefault ? { default: true } : {}),
    ...(prev?.zh || hasZh ? { zh: true } : {}),
  })
}

/**
 * Scan workspace overrides, matching upstream packages and installed packages for `docs/preview.svg` and
 * `docs/preview.zh.svg` so official plugins render their hero preview synchronously on first paint.
 */
export function scanOfficialPreviews(frontendRoot: string): Record<string, OfficialPreviewEntry> {
  const found = new Map<string, OfficialPreviewEntry>()

  const release: string = JSON.parse(readFileSync(join(frontendRoot, 'package.json'), 'utf8')).version
  // Optional connectors need not be installed when the client is built.
  const workspace = join(frontendRoot, 'dsh-packages')
  for (const packages of [workspace, join(frontendRoot, '..', 'deepseek-harness', 'packages')]) {
    if (!existsSync(packages)) continue
    for (const group of readdirSync(packages, { withFileTypes: true })) {
      if (!group.isDirectory()) continue
      const groupDir = join(packages, group.name)
      for (const entry of readdirSync(groupDir, { withFileTypes: true })) {
        if (entry.isDirectory()) recordPreview(join(groupDir, entry.name), found, packages === workspace ? undefined : release)
      }
    }
  }

  const pnpmDir = join(frontendRoot, 'node_modules', '.pnpm')
  if (existsSync(pnpmDir)) {
    for (const storeEntry of readdirSync(pnpmDir, { withFileTypes: true })) {
      if (!storeEntry.isDirectory() || !storeEntry.name.startsWith('@deepseek-ai+')) continue
      const scopeDir = join(pnpmDir, storeEntry.name, 'node_modules', '@deepseek-ai')
      if (!existsSync(scopeDir)) continue
      for (const pkgEntry of readdirSync(scopeDir, { withFileTypes: true })) {
        if (pkgEntry.isDirectory()) recordPreview(join(scopeDir, pkgEntry.name), found, release)
      }
    }
  }

  const sorted = [...found.entries()].sort(([a], [b]) => a.localeCompare(b))
  return Object.fromEntries(sorted)
}

const OFFICIAL_PREVIEWS_DEFINE = JSON.stringify(scanOfficialPreviews(resolve(import.meta.dirname, '../../..')))
const configs = clientBundle(import.meta.dirname, [])({ env: process.env }).map(config => ({
  ...config,
  define: {
    ...config.define,
    __DSH_OFFICIAL_PREVIEWS__: OFFICIAL_PREVIEWS_DEFINE,
  },
}))

export default defineConfig({
  pack: configs,
  define: {
    __DSH_OFFICIAL_PREVIEWS__: OFFICIAL_PREVIEWS_DEFINE,
  },
  run: {
    tasks: {
      stub: {
        command: 'vp pack',
        // Optional upstream artwork and pnpm store contents are outside the package input set.
        cache: false,
      },
    },
  },
})
