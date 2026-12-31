// @vitest-environment jsdom
import { expect, it, vi } from 'vite-plus/test'
import { createApp, h, nextTick, ref } from 'vue'
import { ServerDetail } from '../src/client/ServerDetail.tsx'
import { emptyDraft } from '../src/server-form.ts'

vi.mock('@deepseek-ai/dsh-client-ui-primitives/client', () => ({
  Button: (p: { variant: string; onClick(): void }) => h('button', { class: p.variant, onClick: p.onClick }),
  Input: (p: { value: string; onInput(event: Event): void }) => h('input', { value: p.value, onInput: p.onInput }),
  SegmentedControl: () => null, Tooltip: () => null, IconPlusOutlineRegular: () => null,
  IconTrashOutlineRegular: () => null, Checkbox: () => null, Modal: () => null,
  RiskConfirmation: (p: { open: boolean; onAcknowledgedChange(value: boolean): void; onConfirm(): void }) =>
    p.open ? h('div', [h('button', { id: 'ack', onClick: () => p.onAcknowledgedChange(true) }),
      h('button', { id: 'confirm', onClick: p.onConfirm })]) : null,
}))

it('invalidates stdio save consent on edit or revision change and keeps the draft', async () => {
  const revision = ref('a')
  const initial = { ...emptyDraft(), transport: 'stdio' as const, command: 'first', name: 'example' }
  const onSave = vi.fn()
  const app = createApp(() => h(ServerDetail, { initial, revision: revision.value, taken: [], saving: false, t: key => key, onSave }))
  const root = document.createElement('div')
  const click = (selector: string) => root.querySelector<HTMLButtonElement>(selector)!.click()
  const open = async () => { click('.primary'); await nextTick(); click('#ack'); await nextTick() }
  app.mount(root)
  try {
    await open()
    const input = [...root.querySelectorAll('input')].find(el => el.value === 'first')!
    input.value = 'second'
    input.dispatchEvent(new Event('input'))
    click('#confirm')
    await nextTick()
    expect(onSave).not.toHaveBeenCalled()
    expect(root.querySelector('#confirm')).toBeNull()
    await open()
    revision.value = 'b'
    await nextTick()
    expect(root.querySelector('#confirm')).toBeNull()
    await open()
    click('#confirm')
    click('#confirm')
    expect(onSave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ command: 'second' }))
  } finally { app.unmount() }
})
