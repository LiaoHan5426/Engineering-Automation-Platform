/** File-local source controls around a read-only, incrementally loaded CodeMirror document. */
import { defineComponent, h, onBeforeUnmount, shallowRef, watch } from 'vue'
import { IconCheckOutlineRegular, IconCopyOutlineRegular, IconSearchOutlineRegular, Tooltip, languageForPath, writeClipboard } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { openSearchPanel } from '@codemirror/search'
import type { SourceBodyProps } from './SourceBody.tsx'
import { PreviewEditor, SELECTED_MATCH_LIMIT } from './editor.ts'
import type {} from './locales.ts'
import css from './SourceBody.module.css'

function findAriaKeys(shortcut: { readonly modifier: string } | undefined): string | undefined {
  if (shortcut === undefined) return undefined
  return shortcut.modifier === 'meta' ? 'Meta+F' : 'Control+F'
}

export const SourcePreview = defineComponent((props: SourceBodyProps & {
  content: Extract<SourceBodyProps['content'], { kind: 'text' }>
  path: string
}) => {
  const editor = shallowRef<PreviewEditor | null>(null)
  const findShortcut = props.useFindShortcut(value => value)
  const copyStatus = shallowRef<'copy' | 'copied' | 'copyFailed'>('copy')
  const highlightFailed = shallowRef(false)
  const selectionLimited = shallowRef(false)

  const currentOptions = () => ({
    text: props.content.text,
    wrap: props.wrap,
    path: props.path,
    label: props.t('editor'),
    phrases: {
      Find: props.t('find'),
      next: props.t('next'),
      previous: props.t('previous'),
      all: props.t('all'),
      'match case': props.t('matchCase'),
      regexp: props.t('regexp'),
      'by word': props.t('wholeWord'),
      close: props.t('close'),
      'current match': props.t('currentMatch'),
      'on line': props.t('onLine'),
    },
    onHighlightFailure: () => { highlightFailed.value = true },
    onSelectAll: (limited: boolean) => { selectionLimited.value = limited },
  })

  const mountRef = (node: HTMLDivElement | null) => {
    editor.value?.destroy()
    editor.value = node === null ? null : new PreviewEditor(node, currentOptions())
    props.scrollportRef(editor.value?.view.scrollDOM ?? null, editor.value ?? undefined)
  }

  onBeforeUnmount(() => {
    editor.value?.destroy()
    editor.value = null
  })

  watch(
    () => [props.content.text, props.wrap, props.t],
    () => { editor.value?.update(currentOptions()) },
  )

  watch(
    copyStatus,
    (status, _prev, onCleanup) => {
      if (status !== 'copied') return
      const timer = window.setTimeout(() => { copyStatus.value = 'copy' }, 1000)
      onCleanup(() => { window.clearTimeout(timer) })
    },
  )

  const openSearch = () => {
    if (editor.value !== null) openSearchPanel(editor.value.view)
  }

  return () => {
    const shortcut = findShortcut.value
    return h('div', {
      class: css.renderer,
      'data-code-preview': '',
      onKeydown: (event: KeyboardEvent) => {
        if (shortcut !== undefined && (shortcut.modifier === 'meta' ? event.metaKey : event.ctrlKey)
          && !event.altKey && !event.shiftKey && event.code === 'KeyF') {
          event.preventDefault()
          event.stopPropagation()
          openSearch()
        }
      },
    }, [
      h('div', { class: css.toolbar }, [
        h('span', { class: css.language }, languageForPath(props.path)),
        h('div', { class: css.actions }, [
          h(Tooltip, { label: props.t('search'), ...(shortcut?.keys === undefined ? {} : { shortcutKeys: shortcut.keys }), side: 'bottom', portal: true }, {
            default: () => h('button', {
              type: 'button',
              class: css.action,
              'aria-label': props.t('search'),
              'aria-keyshortcuts': findAriaKeys(shortcut),
              onClick: openSearch,
            }, [h(IconSearchOutlineRegular, { size: 14 })]),
          }),
          h(Tooltip, { label: props.t(copyStatus.value), side: 'bottom', portal: true }, {
            default: () => h('button', {
              type: 'button',
              class: css.action,
              'aria-label': props.t(copyStatus.value),
              onClick: () => {
                const instance = editor.value
                void writeClipboard(props.content.text).then((ok) => {
                  if (editor.value === instance) copyStatus.value = ok ? 'copied' : 'copyFailed'
                })
              },
            }, [copyStatus.value === 'copied' ? h(IconCheckOutlineRegular, { size: 14 }) : h(IconCopyOutlineRegular, { size: 14 })]),
          }),
        ]),
      ]),
      !props.content.eof ? h('p', { class: css.notice }, props.t('partial')) : null,
      copyStatus.value === 'copyFailed' ? h('p', { class: css.notice, role: 'status' }, props.t('copyFailed')) : null,
      selectionLimited.value ? h('p', { class: css.notice, role: 'status' }, props.t('selectionLimited', { count: SELECTED_MATCH_LIMIT })) : null,
      highlightFailed.value ? h('p', { class: css.notice, role: 'status' }, props.t('highlightFailed')) : null,
      h('div', { ref: (el) => { mountRef(el as HTMLDivElement | null) }, class: css.editor }),
    ])
  }
}, {
  props: ['content', 'wrap', 'scrollportRef', 'path', 't', 'useFindShortcut', 'resourceAddress', 'useHostRead'] as never,
  inheritAttrs: false,
})
