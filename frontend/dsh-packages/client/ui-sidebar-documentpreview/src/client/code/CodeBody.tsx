/**
 * Code body: delegates read-only code rendering to the `code.viewer` Component Factory, falling back to the plain-text
 * body when the factory is absent or reports a load or mount failure.
 */
import { defineComponent, h, ref, watch } from 'vue'
import type {} from '@deepseek-ai/dsh-client-ui-code-viewer-vue/client'
import type { PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
import { parseFileAddress } from '@deepseek-ai/dsh-util-workspace-path'
import type { DocumentPreviewProps } from '../document/contract.ts'
import { TextBody } from '../text/TextBody.tsx'

/** Document owner props and Factory renderer used to delegate code presentation. */
export type CodeBodyProps = DocumentPreviewProps & PropsRenderFactories

const CodeFile = defineComponent(
  (
    props: CodeBodyProps & {
      content: Extract<CodeBodyProps['content'], { kind: 'text' }>
      path: string
    },
  ) => {
    const failed = ref(false)
    const onLoadFailure = () => {
      failed.value = true
    }
    watch(
      () => failed.value,
      (isFailed) => {
        if (isFailed) props.scrollportRef(null)
      },
      { flush: 'post' },
    )

    return () => {
      if (failed.value) {
        return h(TextBody, props)
      }
      return props.renderFactorySlot(
        'code.viewer',
        {
          code: props.content.text,
          path: props.path,
          wrap: props.wrap,
          partial: !props.content.eof,
          scrollportRef: props.scrollportRef,
          onLoadFailure,
        },
        {
          fallback: h(TextBody, props),
        },
      )
    }
  },
  {
    name: 'CodeFile',
    inheritAttrs: false,
    props: [
      'addResource',
      'setResources',
      'resourceAddress',
      'content',
      'wrap',
      'scrollportRef',
      'useTabInfo',
      'useSession',
      'sessionId',
      'useProjection',
      'useAccess',
      'useConversation',
      'useInput',
      'inputActions',
      'useRemoteAccess',
      'useSessions',
      'useSessionRetainInfo',
      'useSessionAccess',
      'usePanelInfo',
      'useContextMenu',
      'useResource',
      'useWorkspaces',
      'renderFactorySlot',
      'path',
    ],
  },
)

/**
 * Render accumulated text pages through the `code.viewer` Factory, falling back to plain text on absence or failure.
 */
export const CodeBody = defineComponent(
  (props: CodeBodyProps) => {
    return () => {
      if (props.content.kind !== 'text') return null
      const file = parseFileAddress(props.resourceAddress)
      if (file === undefined) {
        throw new Error(`ui-sidebar-documentpreview: not a file address "${props.resourceAddress}"`)
      }
      return h(CodeFile, {
        ...(props as unknown as Record<string, unknown>),
        key: props.resourceAddress,
        content: props.content,
        path: file.path,
      } as unknown as CodeBodyProps & { content: Extract<CodeBodyProps['content'], { kind: 'text' }>; path: string })
    }
  },
  {
    name: 'CodeBody',
    inheritAttrs: false,
    props: [
      'addResource',
      'setResources',
      'resourceAddress',
      'content',
      'wrap',
      'scrollportRef',
      'useTabInfo',
      'useSession',
      'sessionId',
      'useProjection',
      'useAccess',
      'useConversation',
      'useInput',
      'inputActions',
      'useRemoteAccess',
      'useSessions',
      'useSessionRetainInfo',
      'useSessionAccess',
      'usePanelInfo',
      'useContextMenu',
      'useResource',
      'useWorkspaces',
      'renderFactorySlot',
    ],
  },
)
