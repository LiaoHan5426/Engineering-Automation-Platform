// @vitest-environment jsdom
import { expect, it, vi } from 'vite-plus/test'
import { createApp, h, nextTick, shallowRef } from 'vue'
import { CustomServersSection } from '../src/client/CustomServersSection.tsx'

vi.mock('../src/client/ServerDetail.tsx', () => ({ ServerDetail: () => null }))
vi.mock('@deepseek-ai/dsh-client-ui-primitives/client', () => ({
  Button: () => null, IconSettingsOutlineRegular: () => null, PluginArtworkDefault: () => null, Tooltip: () => null,
  Switch: (props: { onChange(value: boolean): void }) => h('button', { id: 'enable', onClick: () => props.onChange(true) }),
  RiskConfirmation: (props: { onAcknowledgedChange(value: boolean): void; onConfirm(): void }) =>
    h('button', { id: 'confirm', onClick: () => { props.onAcknowledgedChange(true); props.onConfirm() } }),
}))

it('requires fresh consent after a server revision changes under an open prompt', async () => {
  const snapshot = (revision: string) => ({ status: 'ready', revision, servers: [
    { id: 'one', name: 'example', state: 'off', raw: { transport: 'stdio', command: revision } },
  ] })
  const state = shallowRef(snapshot('first'))
  const setEnabled = vi.fn()
  const noop = () => {}
  const app = createApp(CustomServersSection, {
    view: { kind: 'list' }, t: (key: string) => key, useCustomServers: () => state,
    setEnabled, ensure: noop, setView: noop, retry: noop, save: noop, remove: noop,
    probe: noop, dismissFailure: noop, renderFactorySlot: noop,
  })
  const root = document.createElement('div')
  app.mount(root)
  try {
    const click = (id: string) => root.querySelector<HTMLButtonElement>(id)!.click()
    click('#enable')
    await nextTick()
    state.value = snapshot('second')
    click('#confirm') // stale DOM can dispatch before Vue patches it
    await nextTick()
    expect(setEnabled).not.toHaveBeenCalled()
    expect(root.querySelector('#confirm')).toBeNull()
    click('#enable')
    await nextTick()
    click('#confirm')
    expect(setEnabled).toHaveBeenCalledExactlyOnceWith('one', true)
  } finally { app.unmount() }
})
