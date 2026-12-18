/** App-owned portals keep Office state while sidebar bodies detach. */
import { defineComponent, Fragment, h, Teleport } from 'vue'
import type { PropType } from 'vue'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace } from '@deepseek-ai/dsh-client-ui-slots/client'
import { FrameForwardingAttempt } from './Preview.tsx'
import type { RetainedOfficeView } from './retained-views.ts'

type Props = InjectFace<{ readonly hooks: { readonly views: ObservableSnapshot<readonly RetainedOfficeView[]> } }>

function HeldAttempt({ view }: { readonly view: RetainedOfficeView }) {
  const useTabInfo = () => {
    const info = view.props.useTabInfo()
    return { ...info, tab: { ...info.tab, visible: view.attached && info.tab.visible } }
  }
  const revision = view.props.content.kind === 'renderer' ? view.props.content.revision : 0
  return h(FrameForwardingAttempt, {
    key: `${view.props.resourceAddress}:${revision}`,
    useTabInfo,
    useResource: view.props.useResource,
    t: view.props.t,
    content: view.props.content,
    onNativeUnavailable: view.props.onNativeUnavailable,
    actions: view.props.actions,
    office: view.props.office,
  })
}

/** Render each Office occurrence into its stable target, including detached hidden bodies. */
export const RetainedViews = defineComponent({
  name: 'RetainedOfficeViews',
  props: {
    useViews: { type: Function as PropType<Props['useViews']>, required: true },
  },
  setup(props) {
    const held = props.useViews(views => views)

    return () =>
      h(
        Fragment,
        null,
        held.value.map(view =>
          h(Teleport, { key: String(view.key), to: view.target }, [HeldAttempt({ view })]),
        ),
      )
  },
})
