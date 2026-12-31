import { defineComponent, h } from 'vue'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { WarningNotice } from '../WarningNotice.tsx'

export type FontNoticeProps = PropsLocale<'sidebarOffice'> & { readonly fonts: readonly string[] }

export const FontNotice = defineComponent((props: FontNoticeProps) => () => {
  const { fonts, t } = props
  if (!fonts.length) return null
  return h(WarningNotice, {
    items: fonts, marker: 'office-font',
    triggerLabel: t('viewMissingFonts', { count: fonts.length }),
    title: t('missingFontsTitle'), description: t('missingFontsDescription'),
    countLabel: t('missingFontsCount', { count: fonts.length }), closeLabel: t('closeDetails'),
  })
}, { name: 'FontNotice', inheritAttrs: false, props: ['t', 'fonts'] })
