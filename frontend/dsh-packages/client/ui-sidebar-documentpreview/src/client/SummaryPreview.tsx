/** Transient Markdown read from a compaction event by its Chat row. */
import { defineComponent, Fragment, h } from 'vue'
import { FileTypeIcon, MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import css from './TextPreview.module.css'
import markdown from './markdown/MarkdownBody.module.css'

export const SummaryPreview = defineComponent((props: PropsRuntime<'sidebar.right.pane.tab'> & PropsLocale<'documentMarkdown'>) => {
  const tabInfo = props.useTabInfo()
  return () => {
    const params = tabInfo.value.tab.navigation.params
    const text = params && 'summaryMarkdown' in params ? params.summaryMarkdown : undefined
    return h('section', { class: css.body, 'aria-label': props.t('summary.title'), 'data-compaction-preview': '' }, [
      text === undefined
        ? h('p', { class: css.statusLine, role: 'status' }, props.t('summary.expired'))
        : h('div', { class: markdown.document, 'data-document-markdown': '' }, [
            h(MarkdownText, {
              text,
              labels: {
                code: {
                  copyLabel: props.t('code.copy'),
                  copiedLabel: props.t('code.copied'),
                  toolbarLabels: {
                    codeLabel: props.t('codeBlock.title'),
                    wrapLabel: props.t('codeBlock.wrap'),
                    unwrapLabel: props.t('codeBlock.unwrap'),
                  },
                },
                footnotes: props.t('footnotes'),
              },
            }),
          ]),
    ])
  }
}, { props: ['useTabInfo', 't'], inheritAttrs: false })

export const SummaryTitle = defineComponent((props: PropsLocale<'documentMarkdown'>) => {
  return () => h(Fragment, null, [
    h(FileTypeIcon, { kind: 'markdown', size: 16, class: css.titleIcon }),
    props.t('summary.title'),
  ])
}, { props: ['t'], inheritAttrs: false })
