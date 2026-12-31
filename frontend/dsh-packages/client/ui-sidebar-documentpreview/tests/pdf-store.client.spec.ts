/** PDF view preferences survive body remounts without sharing state between tabs. */
import { describe, expect, it } from 'vite-plus/test'
import type { TabId } from '@deepseek-ai/dsh-client-ui-dockkit/client'
import { createPdfStore } from '../src/client/pdf/store.ts'

describe('PDF view store', () => {
  it('isolates sorted page failures and clears them on recovery without losing reading preferences', () => {
    const store = createPdfStore().create()
    const id = 'one' as TabId
    const other = 'two' as TabId
    const actions = store.actions
    const position = { page: 4, top: 285.5, left: 0 }
    actions.position(id, position)
    const snapshot = store.getSnapshot()
    actions.position(id, { ...position })
    expect(store.getSnapshot()).toBe(snapshot)
    for (const page of [12, 2, 12]) actions.failPage(id, page)
    actions.failPage(other, 1)
    actions.zoom(id, { kind: 'fit-width' })
    expect(store.getSnapshot().byTab[id]?.failedPages).toEqual([2, 12])
    actions.recoverPage(id, 2)
    expect(store.getSnapshot().byTab[id]?.failedPages).toEqual([12])
    actions.clearFailedPages(id)
    expect(store.getSnapshot().byTab[id]).toEqual({ position, zoom: { kind: 'fit-width' } })
    expect(store.getSnapshot().byTab[other]?.failedPages).toEqual([1])
  })
  it('keeps the last visible page for each tab and forgets only the closed tab', () => {
    const instance = createPdfStore().create()
    const one = 'one' as TabId
    const two = 'two' as TabId
    instance.actions.position(one, { page: 3 })
    instance.actions.position(two, { page: 2 })
    expect(instance.getSnapshot().byTab).toEqual({ one: { position: { page: 3 } }, two: { position: { page: 2 } } })
    instance.actions.forget(one)
    expect(instance.getSnapshot().byTab).toEqual({ two: { position: { page: 2 } } })
  })

  it('creates independent Session store instances', () => {
    const store = createPdfStore()
    const first = store.create()
    const second = store.create()
    first.actions.position('same-tab' as TabId, { page: 2 })
    expect(second.getSnapshot().byTab).toEqual({})
  })
})
