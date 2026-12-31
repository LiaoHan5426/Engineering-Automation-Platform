/**
 * Read-only CodeMirror code viewer: syntax highlighting, file-local search, and copy controls (Vue 3).
 * Loads the CodeMirror editor chunk on first mount so it stays out of application startup.
 */
import { defineComponent, h, markRaw, onMounted, shallowRef, type Component } from 'vue'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import { StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { CodeKeyAction } from './keys.ts'
import type {} from './index.ts'
import css from './LazyCodeViewer.module.css'

/** Navigation callbacks exposed by the code viewer's virtualized viewport. */
export interface CodeViewerScrollNavigation {
  /** Reveal and highlight a 1-based loaded source line. */
  readonly revealLine: (line: number) => void
  /** Restore a vertical scroll offset in pixels after viewport measurement. */
  readonly restoreScroll: (top: number) => void
}

/** Keycaps and ARIA combination of the find shortcut listed in the shortcut reference. */
export interface FindShortcut {
  /** Localized keycap labels displayed in the search tooltip. */
  readonly keys: readonly string[]
  /** Value for the search button's `aria-keyshortcuts` attribute. */
  readonly aria: string
}

/** Keyboard forwarding to mounted viewers and optional shortcut and color-scheme bindings. */
export interface CodeViewerInjected {
  /**
   * Receive forwarded actions for keys pressed inside one mounted editor until the returned disposer runs.
   * @param root - the editor's root element.
   * @param run - performs one forwarded action on that editor.
   * @returns disposer ending the registration.
   */
  registerEditor(root: Element, run: (action: CodeKeyAction) => void): () => void
  /** Observable hook sources bound by the slot renderer. */
  hooks: {
    /** Active find shortcut keycaps, or `undefined` when absent or yielded to a user-saved shortcut override. */
    findShortcut: ObservableSnapshot<FindShortcut | undefined>
    /** Active application color scheme, or `'light'` when the theme service is absent. */
    colorScheme: ObservableSnapshot<'light' | 'dark'>
  }
}

/** Caller-owned input props for the `code.viewer` Component Factory. */
export interface CodeViewerInput {
  /** Source text to display; incremental prefixes append without resetting editor state. */
  readonly code: string
  /** Optional file path used for language detection and bundled grammar matching. */
  readonly path?: string | undefined
  /** Whether long lines wrap inside the viewport; defaults to `false`. */
  readonly wrap?: boolean | undefined
  /** Whether `code` is a prefix of a partially loaded file, showing a partial-search notice. */
  readonly partial?: boolean | undefined
  /** Optional callback receiving the CodeMirror scrollport and virtual navigation handle, or `null` on unmount. */
  readonly scrollportRef?: ((scrollport: HTMLElement | null, navigation?: CodeViewerScrollNavigation) => void) | undefined
  /** Callback invoked when the CodeMirror module fails to load or mount so the caller can switch to its fallback view. */
  readonly onLoadFailure: () => void
}

/** Complete props received by the `code.viewer` Factory component. */
export type CodeViewerProps = CodeViewerInput & PropsLocale<'codeViewer'> & InjectFace<CodeViewerInjected>

let cachedViewer: Component | null = null

/**
 * Read-only CodeMirror viewer registered as the `code.viewer` Component Factory.
 */
export const LazyCodeViewer = defineComponent<CodeViewerProps>(
  (props) => {
    const loaded = shallowRef<unknown>(cachedViewer)
    const loadFailed = shallowRef(false)

    onMounted(() => {
      if (loaded.value !== null) return
      void import('./code-viewer.tsx')
        .then((mod) => {
          cachedViewer = markRaw(mod.CodeViewer as Component)
          loaded.value = cachedViewer
        })
        .catch(() => {
          loadFailed.value = true
          props.onLoadFailure()
        })
    })

    return () => {
      if (loadFailed.value) return null
      if (loaded.value !== null) return h(loaded.value as Component, props)
      return h('span', { class: css.loading, role: 'status', 'aria-label': props.t('loading'), 'data-code-viewer-loading': '' }, [
        h(StateDot, { state: 'ongoing', size: 28 }),
        h('span', undefined, props.t('loading')),
      ])
    }
  },
  {
    name: 'LazyCodeViewer',
    props: ['code', 'path', 'wrap', 'partial', 'scrollportRef', 'onLoadFailure', 't', 'registerEditor', 'useFindShortcut', 'useColorScheme'],
  },
)
