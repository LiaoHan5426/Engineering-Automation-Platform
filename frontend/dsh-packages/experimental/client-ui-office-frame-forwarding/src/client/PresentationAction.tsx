/** Playback contribution inside the existing document toolbar. */
import { defineComponent, h } from 'vue'
import type { PropType } from 'vue'
import type { PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PresentationStore } from './presentation-store.ts'
import { IconPlayOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { FileToolbarButton } from './primitives/FileToolbar.tsx'

/** Document header props and its native view's shared controls. */
export type PresentationActionProps = PropsRuntime<'sidebar.right.tab.document.office.native.action'>
  & PropsStore<PresentationStore> & PropsLocale<'desktopOffice'>

/** Show playback only while this tab owns a mounted presentation. */
export const PresentationAction = defineComponent({
  name: 'PresentationAction',
  props: {
    useTabInfo: { type: Function as PropType<PresentationActionProps['useTabInfo']>, required: true },
    useStore: { type: Function as PropType<PresentationActionProps['useStore']>, required: true },
    t: { type: Function as PropType<PresentationActionProps['t']>, required: true },
  },
  setup(props) {
    const { tab } = props.useTabInfo()
    const action = props.useStore(state => state.byTab[tab.id])

    return () => {
      const current = action.value
      if (current === undefined) return null
      return FileToolbarButton({
        icon: h(IconPlayOutlineRegular),
        label: props.t('play'),
        disabled: current.disabled,
        onClick: current.play,
      })
    }
  },
})
