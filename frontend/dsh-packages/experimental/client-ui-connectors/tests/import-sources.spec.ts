import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, it, onTestFinished } from 'vite-plus/test'
import { readSources } from '../src/import/index.ts'

it('scans the five registered tools in isolation and drops unsupported fields', async () => {
  const home = await mkdtemp(join(tmpdir(), 'connector-import-'))
  onTestFinished(() => rm(home, { recursive: true, force: true }))
  const servers = { sample: { command: 'demo', env: { OMIT: 'ignored-field' } } }
  for (const [name, config] of [
    ['.kimi-code/mcp.json', { mcpServers: servers }],
    ['.zcode/cli/config.json', { mcp: { servers } }],
    ['.gemini/config/mcp_config.json', { mcpServers: servers }],
  ] as const) {
    const file = join(home, name)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, JSON.stringify(config))
  }
  const results = await readSources(() => undefined, home)
  expect(results.map(row => row.file.kind)).toEqual(['codex','claude-code','kimi-code','zcode','antigravity'])
  for (const row of results.slice(2)) {
    expect(row.reading).toMatchObject({ state: 'read', servers: [{ draft: { command: 'demo' } }] })
    expect(JSON.stringify(row.reading)).not.toContain('ignored-field')
  }
})
