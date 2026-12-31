/**
 * Lazily loaded CodeMirror code viewer body: toolbar controls, status notices, keyboard registration, and mounted
 * {@link PreviewEditor} lifecycle (Vue 3).
 */
import { computed, defineComponent, h, onBeforeUnmount, ref, watch } from 'vue'
import {
  IconCheckOutlineRegular, IconCopyOutlineRegular, IconSearchOutlineRegular, Tooltip, languageForPath, writeClipboard,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { CodeViewerProps } from './LazyCodeViewer.tsx'
import { PreviewEditor } from './editor.ts'
import css from './code-viewer.module.css'

/**
 * Mounted code viewer surface loaded on demand by {@link LazyCodeViewer}.
 */
export const CodeViewer = defineComponent<CodeViewerProps>(
  (props) => {
    const failed = ref(false)
    const containerRef = ref<HTMLDivElement | null>(null)
    let editor: PreviewEditor | null = null
    let releaseKeys: (() => void) | undefined
    let copyTimer: number | undefined

    const findShortcut = props.useFindShortcut(value => value)
    const dark = props.useColorScheme(scheme => scheme === 'dark')
    const searchOpen = ref(false)
    const copyStatus = ref<'copy' | 'copied' | 'copyFailed'>('copy')
    const pathKey = computed(() => props.path ?? '')
    const highlightFailureKey = ref<string | undefined>(undefined)
    const highlightFailed = computed(() => highlightFailureKey.value === pathKey.value)

    const buildOptions = () => ({
      text: props.code,
      wrap: props.wrap ?? false,
      dark: dark.value,
      path: props.path,
      label: props.t('editor'),
      phrases: {
        Find: props.t('find'),
        next: props.t('next'),
        previous: props.t('previous'),
        'match case': props.t('matchCase'),
        regexp: props.t('regexp'),
        'by word': props.t('wholeWord'),
        close: props.t('close'),
        'current match': props.t('currentMatch'),
        'on line': props.t('onLine'),
        'match count': props.t('matchCount', { current: '$1', total: '$2' }),
        'no results': props.t('noResults'),
      },
      onHighlightFailure: () => { highlightFailureKey.value = pathKey.value },
      onSearchOpenChange: (open: boolean) => { searchOpen.value = open },
    })

    const cleanupEditor = () => {
      props.scrollportRef?.(null, undefined)
      releaseKeys?.()
      releaseKeys = undefined
      editor?.destroy()
      editor = null
    }

    watch(
      [containerRef, () => props.registerEditor],
      ([node]) => {
        cleanupEditor()
        if (node === null) return
        try {
          editor = new PreviewEditor(node, buildOptions())
        } catch {
          failed.value = true
          props.onLoadFailure()
          return
        }
        const instance = editor
        releaseKeys = props.registerEditor(instance.view.dom, (action) => {
          if (action !== 'copy') {
            instance.run(action)
            return
          }
          void writeClipboard(instance.copiedText()).then((ok) => {
            if (editor === instance) copyStatus.value = ok ? 'copy' : 'copyFailed'
          })
        })
        props.scrollportRef?.(instance.view.scrollDOM, instance)
      },
      { flush: 'post' },
    )

    watch(pathKey, () => {
      highlightFailureKey.value = undefined
    })

    watch(
      [() => props.code, () => props.wrap, dark, () => props.t, () => props.path],
      () => {
        editor?.update(buildOptions())
      },
    )

    watch(copyStatus, (status) => {
      if (copyTimer !== undefined) {
        window.clearTimeout(copyTimer)
        copyTimer = undefined
      }
      if (status === 'copied') {
        copyTimer = window.setTimeout(() => { copyStatus.value = 'copy' }, 1000)
      }
    })

    onBeforeUnmount(() => {
      if (copyTimer !== undefined) window.clearTimeout(copyTimer)
      cleanupEditor()
    })

    return () => {
      if (failed.value) return null
      const t = props.t
      const shortcut = findShortcut.value
      const status = copyStatus.value
      return h('div', { class: css.renderer, 'data-code-viewer': '' }, [
        h('div', { class: css.toolbar }, [
          h('span', { class: css.language }, props.path === undefined ? undefined : languageForPath(props.path)),
          h('div', { class: css.actions }, [
            h(
              Tooltip,
              { label: t('search'), ...(shortcut ? { shortcutKeys: shortcut.keys } : {}), side: 'bottom', portal: true },
              {
                default: () => h(
                  'button',
                  {
                    type: 'button',
                    class: css.action,
                    'aria-label': t('search'),
                    'aria-keyshortcuts': shortcut?.aria,
                    'data-active': searchOpen.value || undefined,
                    onClick: () => { editor?.toggleSearch() },
                  },
                  [h(IconSearchOutlineRegular, { size: 14 })],
                ),
              },
            ),
            h(
              Tooltip,
              { label: t(status), side: 'bottom', portal: true },
              {
                default: () => h(
                  'button',
                  {
                    type: 'button',
                    class: css.action,
                    'aria-label': t(status),
                    onClick: () => {
                      const instance = editor
                      void writeClipboard(props.code).then((ok) => {
                        if (editor === instance) copyStatus.value = ok ? 'copied' : 'copyFailed'
                      })
                    },
                  },
                  [status === 'copied' ? h(IconCheckOutlineRegular, { size: 14 }) : h(IconCopyOutlineRegular, { size: 14 })],
                ),
              },
            ),
          ]),
        ]),
        props.partial ? h('p', { class: css.notice }, t('partial')) : null,
        status === 'copyFailed' ? h('p', { class: css.notice, role: 'status' }, t('copyFailed')) : null,
        highlightFailed.value ? h('p', { class: css.notice, role: 'status' }, t('highlightFailed')) : null,
        h('div', { ref: containerRef, class: css.editor }),
      ])
    }
  },
  {
    name: 'CodeViewer',
    props: ['code', 'path', 'wrap', 'partial', 'scrollportRef', 'onLoadFailure', 't', 'registerEditor', 'useFindShortcut', 'useColorScheme'],
  },
)
