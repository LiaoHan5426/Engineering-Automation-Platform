/** One presentation Factory and the adapters for keyed Workspace notices. */
import { defineComponent, h } from 'vue'
import { IconWarningOutlineRegular, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ArchiveToastEntryProps, ToastEntryProps, WorkspaceToastProps } from '../contract/toast.ts'

/** Render one notice using the shared Factory. */
export const ToastEntry = defineComponent(<P extends PropsRuntime<'workspace.toast'>>(props: ToastEntryProps<P>) => {
  return () => props.renderFactorySlot('workspace.toast.content', {
    ...props.display(props, props.t, props.dismissToast),
    seq: props.seq,
    onDone: props.dismissToast,
  })
}, {
  name: 'ToastEntry',
  inheritAttrs: false,
  props: ['dismissToast', 'display', 't', 'renderFactorySlot', 'seq', 'sessionId', 'workspaceId', 'reason', 'message', 'text', 'path', 'count', 'target', 'kind', 'tone'] as never,
})

/** Keep the archive filter action reactive without subscribing unrelated notices. */
export const ArchiveToastEntry = defineComponent<ArchiveToastEntryProps>((props) => {
  const archivedVisible = props.useStore(state => (state.archivedFilter ?? 'default') !== 'default')
  return () => {
    const fields = props.display(props, props.t, props.dismissToast)
    return props.renderFactorySlot('workspace.toast.content', {
      ...fields,
      actions: [...fields.actions ?? [], ...archivedVisible.value ? [] : [props.filterAction(props, props.t, props.dismissToast)]],
      seq: props.seq,
      onDone: props.dismissToast,
    })
  }
}, {
  name: 'ArchiveToastEntry',
  inheritAttrs: false,
  props: ['dismissToast', 'display', 'filterAction', 'useStore', 't', 'renderFactorySlot', 'seq', 'kind', 'message', 'tone', 'count', 'sessionId', 'workspaceId', 'archivedCount'] as never,
})

/** Present plain display data with the shared primitive's timing and portal. */
export const WorkspaceToast = defineComponent((props: WorkspaceToastProps) => {
  return () => h(Toast, {
    key: props.seq,
    text: props.text,
    onDone: props.onDone,
    ...props.tone === 'success' ? { tone: 'success' as const } : {},
    ...props.tone === 'warning' ? { icon: h(IconWarningOutlineRegular) } : {},
    ...props.holdMs === undefined ? {} : { holdMs: props.holdMs },
    ...props.actions === undefined ? {} : { actions: props.actions },
  })
}, {
  name: 'WorkspaceToast',
  inheritAttrs: false,
  props: ['seq', 'text', 'tone', 'holdMs', 'actions', 'onDone'],
})
