/**
 * Ordinary occupant registered into each ui-workspace directory-flow hole.
 */
import { defineComponent, type PropType } from 'vue'
import type { PropsRenderFactories, PropsRuntime, RenderFactorySlot } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { DirectoryFlowOwnerProps } from '@deepseek-ai/dsh-client-ui-workspace-vue/client'

/** Props of the occupant: one hole's owner conversation plus the framework render seats. */
export type DirectoryFlowOutletProps =
  PropsRuntime<'sidebar.workspaces.directoryFlow'> & PropsRenderFactories

/** Forward the hole owner's conversation to the unified Factory occurrence. */
export const DirectoryFlowOutlet = defineComponent({
  name: 'DirectoryFlowOutlet',
  inheritAttrs: false,
  props: {
    renderFactorySlot: { type: Function as PropType<RenderFactorySlot>, required: true },
    open: { type: Boolean, required: true },
    busy: { type: Boolean, required: true },
    onPicked: { type: Function as PropType<DirectoryFlowOwnerProps['onPicked']>, required: true },
    onCancel: { type: Function as PropType<DirectoryFlowOwnerProps['onCancel']>, required: true },
    onError: { type: Function as PropType<DirectoryFlowOwnerProps['onError']>, required: true },
  },
  setup(props: DirectoryFlowOutletProps) {
    return () =>
      props.renderFactorySlot(
        'directory.browser',
        {
          open: props.open,
          busy: props.busy,
          onPicked: props.onPicked,
          onCancel: props.onCancel,
          onError: props.onError,
        },
        { fallback: null },
      )
  },
})
