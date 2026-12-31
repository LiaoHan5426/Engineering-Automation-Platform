// @vitest-environment jsdom
import { createApp, h, nextTick, shallowRef } from 'vue'
import { expect, it } from 'vite-plus/test'
import { bindSnapshotSelector, makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import type { TabId } from '@deepseek-ai/dsh-client-ui-dockkit/client'
import { OfficeFontAction } from '../src/client/office/OfficeFontAction.tsx'
import { createOfficeStore } from '../src/client/office/store.ts'
import { PdfPageNoticeAction } from '../src/client/pdf/PageNotice.tsx'
import { createPdfStore } from '../src/client/pdf/store.ts'
import { en } from '../src/client/pdf/locales.ts'

it('forwards PDF failures independently of Office fonts and closes details when cleared', async () => {
  const pdf = createPdfStore().create()
  const office = createOfficeStore().create()
  const id = 'office' as TabId
  const info = shallowRef({ tab: { id } })
  const useTabInfo = () => info
  const root = document.body.appendChild(document.createElement('div'))
  const app = createApp(() => h(OfficeFontAction, {
    content: { kind: 'renderer', revision: 1 }, useTabInfo, useStore: bindSnapshotSelector(office),
    renderSlot(name: string, _owner: object, options: { hookContext: typeof useTabInfo; entryKey: string }) {
      expect(name).toBe('sidebar.right.tab.document.office.pdf.action')
      expect(options.entryKey).toBe('@deepseek-ai/dsh-client-ui-sidebar-documentpreview-vue/office')
      return h(PdfPageNoticeAction, { useTabInfo: options.hookContext, useStore: bindSnapshotSelector(pdf), t: makeTranslate(en) })
    },
  }))
  try {
    app.mount(root)
    pdf.actions.failPage('other' as TabId, 9)
    await nextTick()
    expect(root.querySelector('button')).toBeNull()
    pdf.actions.failPage(id, 5)
    pdf.actions.failPage(id, 2)
    await nextTick()
    const button = root.querySelector<HTMLButtonElement>('[data-pdf-page-warning] button')!
    expect(button).not.toBeNull()
    button.click()
    await nextTick()
    const panel = document.getElementById(button.getAttribute('aria-controls')!)!
    expect(Array.from(panel.querySelectorAll('li'), item => item.textContent)).toEqual(['PDF page 2', 'PDF page 5'])
    pdf.actions.clearFailedPages(id)
    await nextTick()
    expect(panel.isConnected).toBe(false)
    expect(root.querySelector('button')).toBeNull()
  } finally {
    app.unmount()
    root.remove()
  }
})
