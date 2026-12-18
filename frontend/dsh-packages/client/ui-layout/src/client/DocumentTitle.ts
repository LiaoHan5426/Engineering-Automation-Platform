/** Browser title selection follows the active main panel without subscribing the frame. */
import { defineComponent, onUnmounted, watch, type DefineComponent, type PropType } from 'vue'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { asRef } from './vue-hook.ts'

/** Props for the browser title projection. */
export type DocumentTitleProps = Pick<PropsRuntime<'root'>, 'useSessions' | 'usePanelInfo'> & {
  /** Build-configured or localized product title. */
  productTitle: string
}

/**
 * Project the selected durable session title into the browser title and
 * restore the build-selected product title when unmounted.
 */
export const DocumentTitle: DefineComponent<DocumentTitleProps> = defineComponent({
  name: 'DocumentTitle',
  props: {
    useSessions: { type: Function as PropType<DocumentTitleProps['useSessions']>, required: true },
    usePanelInfo: { type: Function as PropType<DocumentTitleProps['usePanelInfo']>, required: true },
    productTitle: { type: String, required: true },
  },
  setup(props) {
    const showSessionTitleRef = asRef(props.usePanelInfo(info => info.activePanelId === null))
    const titleRef = asRef(props.useSessions((state) => {
      const current = Object.values(state.byId)
        .find(session => (session.retainedBy.mainView ?? 0) > 0)?.id
      return !showSessionTitleRef.value || current === undefined ? undefined : state.byId[current]?.title
    }))

    watch(
      [() => props.productTitle, () => titleRef.value],
      ([productTitle, title]) => {
        document.title = title === undefined ? productTitle : `${title} — ${productTitle}`
      },
      { immediate: true },
    )

    onUnmounted(() => {
      document.title = props.productTitle
    })

    return () => null
  },
}) as unknown as DefineComponent<DocumentTitleProps>
