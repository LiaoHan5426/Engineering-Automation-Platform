/** Lazy source preview keeps the CodeMirror runtime and grammars out of application startup. */
import { defineAsyncComponent, defineComponent, h, Suspense } from 'vue'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { parseFileAddress } from '@deepseek-ai/dsh-util-workspace-path'
import type { DocumentPreviewProps } from '../document/contract.ts'
import { LoadingIndicator } from '../LoadingIndicator.tsx'
import type {} from './locales.ts'

const SourcePreview = defineAsyncComponent(async () => (await import('./source-preview.tsx')).SourcePreview)

export interface FindShortcut {
  readonly keys: readonly string[]
  readonly modifier: 'meta' | 'control'
}

export interface SourceInjected {
  hooks: { findShortcut: ObservableSnapshot<FindShortcut | undefined> }
}

export type SourceBodyProps = DocumentPreviewProps & PropsLocale<'sidebarSourcePreview'> & InjectFace<SourceInjected>

export const SourceBody = defineComponent((props: SourceBodyProps) => {
  return () => {
    if (props.content.kind !== 'text') return null
    const file = parseFileAddress(props.resourceAddress)
    if (file === undefined) {
      throw new Error(`ui-sidebar-documentpreview: not a file address "${props.resourceAddress}"`)
    }
    return h(Suspense, null, {
      default: () => h(SourcePreview, {
        key: props.resourceAddress,
        ...props,
        content: props.content as Extract<SourceBodyProps['content'], { kind: 'text' }>,
        path: file.path,
      }),
      fallback: () => h(LoadingIndicator, { label: props.t('loading') }),
    })
  }
}, {
  props: ['content', 'wrap', 'scrollportRef', 'resourceAddress', 'useHostRead', 'useFindShortcut', 't'] as never,
  inheritAttrs: false,
})
