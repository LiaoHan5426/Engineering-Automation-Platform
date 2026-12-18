/** Default native Office body; the document preview renders the format-specific fallback after a reported failure. */
import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PropType } from 'vue'
import type { PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-documentpreview-vue/client'
import type { PresentationStore, PresentationAction } from './presentation-store.ts'
import type { TabId } from '@deepseek-ai/dsh-client-ui-dockkit/client'
import { OfficeView } from './View.tsx'
import type { OfficePreviewClient } from './service.ts'

/** Default preview consumes the native child slot and its owning connection. */
export type PreviewProps = PropsRuntime<'sidebar.right.tab.document.office.native'> & PropsLocale<'desktopOffice'>
  & PropsStore<PresentationStore> & { readonly office: OfficePreviewClient }

/** Mount one native attempt per source revision; an opening or rendering failure is reported once to the document preview. */
export const FrameForwardingAttempt = defineComponent({
  name: 'FrameForwardingAttempt',
  inheritAttrs: false,
  props: {
    useTabInfo: { type: Function as PropType<PreviewProps['useTabInfo']>, required: true },
    useResource: { type: Function as PropType<PreviewProps['useResource']>, required: true },
    t: { type: Function as PropType<PreviewProps['t']>, required: true },
    content: { type: Object as PropType<PreviewProps['content']>, required: true },
    onNativeUnavailable: { type: Function as PropType<PreviewProps['onNativeUnavailable']>, required: true },
    actions: { type: Object as PropType<PreviewProps['actions']>, required: true },
    office: { type: Object as PropType<OfficePreviewClient>, required: true },
  },
  setup(props) {
    const failed = ref(false)
    let reported = false

    const reportFailure = (error: unknown): void => {
      if (reported) return
      reported = true
      console.warn('Office FrameForwarding preview failed; using format-specific fallback.', error)
      failed.value = true
      props.onNativeUnavailable()
    }
    const loaded = (version: string): void => {
      if (props.content.kind === 'renderer') props.content.loaded(version)
    }
    const registerPresentation = (tab: TabId, action: PresentationAction) => {
      props.actions.present(tab, action)
      return () => { props.actions.retire(tab, action.play) }
    }

    return () => {
      if (failed.value) return null
      return h(OfficeView, {
        useTabInfo: props.useTabInfo,
        useResource: props.useResource,
        t: props.t,
        revision: props.content.kind === 'renderer' ? props.content.revision : 0,
        connection: props.office.connection,
        registerPresentation,
        onFailure: reportFailure,
        onLoaded: loaded,
      })
    }
  },
})

/** Mount the tab's retained native body; the document preview renders this slot only for DOCX, XLSX, and PPTX sources. */
export const Preview = defineComponent({
  name: 'OfficePreview',
  inheritAttrs: false,
  setup(_props, { attrs }) {
    const p = attrs as unknown as PreviewProps
    const { tab } = p.useTabInfo()
    const mount = ref<HTMLDivElement | null>(null)
    let detach: (() => void) | undefined

    onMounted(() => {
      if (mount.value !== null) {
        detach = p.office.views.attach(tab.signal, mount.value, attrs as unknown as PreviewProps)
      }
    })
    onBeforeUnmount(() => {
      detach?.()
      detach = undefined
    })
    watch(
      () => attrs,
      (next) => { p.office.views.update(tab.signal, next as unknown as PreviewProps) },
      { deep: false },
    )

    return () => h('div', { ref: mount, style: { height: '100%', minHeight: '0' } })
  },
})
