import { defineComponent, h } from 'vue'
import type { PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import { WarningNotice } from '../WarningNotice.tsx'
import type { PdfStore } from './store.ts'

type Props = PropsRuntime<'sidebar.right.tab.document.action'> & PropsStore<PdfStore> & PropsLocale<'sidebarPdf'>

export const PdfPageNoticeAction = defineComponent((props: Props) => {
  const info = props.useTabInfo()
  const byTab = props.useStore(state => state.byTab)
  return () => {
    const pages = byTab.value[info.value.tab.id]?.failedPages
    if (!pages?.length) return null
    const { t } = props
    return h(WarningNotice, {
      key: info.value.tab.id, marker: 'pdf-page', items: pages.map(page => t('pageImage', { page })),
      triggerLabel: t('viewFailedPages', { count: pages.length }), title: t('failedPagesTitle'),
      description: t('failedPagesDescription'), countLabel: t('failedPagesCount', { count: pages.length }),
      closeLabel: t('closeDetails'),
    })
  }
}, { props: ['useTabInfo', 'useStore', 't'], inheritAttrs: false })
