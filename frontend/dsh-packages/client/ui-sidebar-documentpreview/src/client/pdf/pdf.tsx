/** PDF page presentation; binary content and tab information come from the document owner. */
import { computed, defineComponent, h, ref, shallowRef, watch, type Component, type VNodeChild } from 'vue'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { TabId } from '@deepseek-ai/dsh-client-ui-dockkit/client'
import type { DocumentPreviewProps } from '../document/contract.ts'
import type { PdfStore, PdfView } from './store.ts'
import { PreviewViewer } from './viewer.ts'
import { preloadPdf } from './preload.ts'
import { openPdf } from './runtime.ts'
import { PdfWorkerFailure } from './errors.ts'
import type { ZoomViewportProps } from '../zoom/ZoomViewport.tsx'
import type { ZoomLabels, ZoomPreference } from '../zoom/types.ts'
import type {} from './locales.ts'
import css from './PdfBody.module.css'
/** A record's viewing preferences survive body unmounts and leave with the tab. */
export interface PdfBodyInjected {
  /**
     * Retain viewing preferences until the tab record ends.
     * @param tabId - owning tab.
     * @param signal - tab-record lifetime, not body visibility.
     */
  readonly retainTab: (tabId: TabId, signal: AbortSignal) => void
  /** Main-bundle viewport reused by the lazy PDF body. */
  readonly ZoomViewport: Component<ZoomViewportProps>
}
/** Standard document props plus the PDF entry's locale, viewing store, and lifetime callback. */
export type PdfBodyProps = DocumentPreviewProps & PropsLocale<'sidebarPdf'> & PropsStore<PdfStore> & PdfBodyInjected
type LoadState = {
  readonly kind: 'loaded'
  readonly data: Uint8Array<ArrayBuffer>
  readonly width: number
  readonly applyZoom: NonNullable<ZoomViewportProps['applyZoom']>
  readonly signal: AbortSignal
} | {
  readonly kind: 'failed'
  readonly data: Uint8Array<ArrayBuffer>
  readonly error: unknown
}
const DEFAULT_PDF_VIEW: PdfView = { position: { page: 1 } }
const FIT_WIDTH: ZoomPreference = { kind: 'fit-width' }
/**
 * Present a PDF with tab-local viewing preferences and component-owned rendering resources.
 * @param props - complete bytes, framework-owned tab/store/locale seats, and main-bundle loading content.
 * @returns the PDF reader.
 */
export const PdfBody = defineComponent((props: PdfBodyProps & {
  readonly loading: VNodeChild
}) => {
  const info = props.useTabInfo()
  const tabId = info.value.tab.id
  const view = props.useStore(state => state.byTab[tabId] ?? DEFAULT_PDF_VIEW)
  const data = computed(() => props.content.kind === 'bytes' ? props.content.data : undefined)
  const load = shallowRef<LoadState>()
  const attempt = ref(0)
  const host = shallowRef<HTMLDivElement>()
  let viewer: PreviewViewer | undefined
  const pageLabel = (page: number) => props.t('pageImage', { page })
  const failedPageLabel = (page: number) => props.t('pageFailed', { page })
  watch(() => props.t, () => viewer?.labelPages(pageLabel, failedPageLabel))
  const setPreference = (value: ZoomPreference): void => {
    const scale = value.kind === 'fixed' ? value.scale : viewer?.fitZoom(24)
    if (scale !== undefined) props.actions.zoom(tabId, { kind: 'fixed', scale })
  }
  watch(() => [props.retainTab, info.value.tab.id, info.value.tab.signal] as const, () => {
    props.retainTab(info.value.tab.id, info.value.tab.signal)
  }, { immediate: true })
  watch([data, () => info.value.tab.signal, attempt], ([data, tabSignal], _previous, onCleanup) => {
    props.actions.clearFailedPages(info.value.tab.id)
    if (data === undefined || tabSignal.aborted) return
    const lifetime = new AbortController()
    const signal = AbortSignal.any([lifetime.signal, tabSignal])
    load.value = undefined
    const fail = (error: unknown): void => {
      if (signal.aborted) return
      lifetime.abort()
      load.value = { kind: 'failed', data, error }
    }
    const session = openPdf(data, signal, fail)
    const dispose = (): void => {
      viewer?.destroy()
      viewer = undefined
      props.actions.clearFailedPages(tabId)
      void session.dispose()
    }
    if (signal.aborted) dispose()
    else signal.addEventListener('abort', dispose, { once: true })
    void session.document.then(async document => {
      if (signal.aborted) return
      const position = view.value.position
      const { width, initialPage } = await preloadPdf(document, position.page, signal)
      if (signal.aborted) return
      load.value = {
        kind: 'loaded', data, signal, width,
        applyZoom(zoom, options) {
          if (signal.aborted) return
          if (viewer) return viewer.applyZoom(zoom, options)
          if (!host.value) return
          try {
            viewer = new PreviewViewer(host.value, document, {
              position, zoom, pageLabel, failedPageLabel,
              ...(initialPage === undefined ? {} : { initialPage }),
              onPosition: next => { if (!signal.aborted) props.actions.position(tabId, next) },
              onPageFailure: page => { if (!signal.aborted) props.actions.failPage(tabId, page) },
            })
          } catch (error) { fail(error) }
        },
      }
    }).catch(fail)
    onCleanup(() => { lifetime.abort() })
  }, { immediate: true })
  return () => {
    const { t, ZoomViewport } = props
    const currentData = data.value
    const currentLoad = load.value
    const currentView = view.value
    const preference = currentView.zoom ?? FIT_WIDTH
    const labels: ZoomLabels = {
      controls: t('zoomControls'), menu: t('zoomMenu'), out: t('zoomOut'), into: t('zoomIn'),
      fitWidth: t('zoomFitWidth'), value: percent => t('zoomValue', { percent }),
    }
    if (currentData === undefined)
      return h('p', {
        'class': css.status,
        'role': 'alert',
      }, [
        t('unsupported'),
      ])
    if (currentLoad?.data !== currentData)
      return props.loading
    if (currentLoad.kind === 'failed') {
      return h('div', {
        'class': css.status,
        'role': 'alert',
      }, [
        h('span', {}, [
          failureText(currentLoad.error, t),
        ]),
        h(Button, {
          'size': 'sm',
          'onClick': () => { attempt.value++ },
        }, {
          default: () => [
            t('retry'),
          ],
        }),
      ])
    }
    return h(ZoomViewport, {
      preference, intrinsicWidth: currentLoad.width, horizontalInset: 24, labels,
      signal: currentLoad.signal,
      onPreference: setPreference, applyZoom: currentLoad.applyZoom,
      children: [h('div', { ref: host, class: css.body, 'data-pdf-preview': '' })],
    })
  }
}, { name: 'PdfBody', inheritAttrs: false, props: ['addResource','setResources','resourceAddress','content','wrap','scrollportRef','useTabInfo','useSession','sessionId','useProjection','useAccess','useConversation','useInput','inputActions','useRemoteAccess','useSessions','useSessionRetainInfo','useSessionAccess','usePanelInfo','useContextMenu','useResource','useWorkspaces','t','useStore','actions','retainTab','ZoomViewport','loading'] })

function failureText(error: unknown, t: PropsLocale<'sidebarPdf'>['t']): string {
  if (error instanceof PdfWorkerFailure)
    return t('workerFailed')
  if (error instanceof Error && error.name === 'PasswordException')
    return t('password')
  return t('failed', { message: error instanceof Error ? error.message : String(error) })
}
