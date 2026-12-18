/**
 * Unified Factory `directory.browser`: the single name every consumer of the
 * workspace directory flow renders.
 */
import { defineComponent, type PropType } from 'vue'
import type { FactoryComponentPropsOf, RenderFactorySlot } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { DirectoryFlowOwnerProps } from '@deepseek-ai/dsh-client-ui-workspace-vue/client'

/** Provider Factory names the unified entry can forward to. */
export type DirectoryFlowSurface = 'directory.browser.web' | 'directory.browser.native'

/** Registrant face: the provider chosen from the boot advertisement. */
export interface DirectoryFlowRouting {
  /** Provider Factory this boot's backend kind selects. */
  readonly surface: DirectoryFlowSurface
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface SlotFactoryMap {
    'directory.browser': {
      scope: 'root'
      props: DirectoryFlowOwnerProps
      inject: DirectoryFlowRouting
    }
  }
}

function forward(
  renderFactorySlot: RenderFactorySlot,
  surface: DirectoryFlowSurface,
  owner: DirectoryFlowOwnerProps,
) {
  switch (surface) {
    case 'directory.browser.web':
      return renderFactorySlot<'directory.browser.web'>('directory.browser.web', owner, { fallback: null })
    case 'directory.browser.native':
      return renderFactorySlot<'directory.browser.native'>('directory.browser.native', owner, { fallback: null })
  }
}

/** Unified Factory definition: a renderless router. */
export const DirectoryFlow = defineComponent({
  name: 'DirectoryFlow',
  inheritAttrs: false,
  props: {
    renderFactorySlot: { type: Function as PropType<RenderFactorySlot>, required: true },
    surface: { type: String as PropType<DirectoryFlowSurface>, required: true },
    open: { type: Boolean, required: true },
    busy: { type: Boolean, required: true },
    onPicked: { type: Function as PropType<DirectoryFlowOwnerProps['onPicked']>, required: true },
    onCancel: { type: Function as PropType<DirectoryFlowOwnerProps['onCancel']>, required: true },
    onError: { type: Function as PropType<DirectoryFlowOwnerProps['onError']>, required: true },
  },
  setup(props: FactoryComponentPropsOf<'directory.browser'>) {
    return () =>
      forward(props.renderFactorySlot, props.surface, {
        open: props.open,
        busy: props.busy,
        onPicked: props.onPicked,
        onCancel: props.onCancel,
        onError: props.onError,
      })
  },
})
