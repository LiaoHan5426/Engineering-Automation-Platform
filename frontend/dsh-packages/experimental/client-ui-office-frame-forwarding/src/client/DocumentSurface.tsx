/** Mount lifecycle and document geometry; rendering failure never stops content-view synchronization. */
import { defineComponent, h, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PropType, Ref } from 'vue'
import type { FrameContentView } from '@deepseek-ai/dsh-frame-forwarding/client'
import type { FrameConnectionId } from '@deepseek-ai/dsh-frame-forwarding/types'
import type { OfficeConnection, OfficeDocumentActions } from './connection.ts'
import type { DocumentState, Props as ViewProps } from './View.tsx'
import type { OfficePaintRequest, Rect } from '../types.ts'
import { assertNever } from '@deepseek-ai/dsh-util-values'
import { MAX_OFFICE_PIXEL_DIMENSION } from '../render-limits.ts'
import { measureContentView } from './content-view.ts'
import { ViewportRenderer, renderWindow } from './viewport-renderer.ts'
import { ProgressivePages, previewPages, visiblePage } from './progressive.ts'
import { SheetHeaders } from './headers.ts'
import { documentViewport } from './zoom.ts'
import { pageClipPath } from './pages.ts'
import css from './Editor.module.css'

/** Imperative operations owned by the mounted document, not by the View's error state. */
export interface DocumentSurfaceControls {
  refresh(): void
  invalidate(area?: Rect): void
  headers(): void
  stop(): Promise<void>
}

/**
 * Mount the video displaying the Office viewport.
 */
export const DocumentSurface = defineComponent({
  name: 'DocumentSurface',
  props: {
    document: { type: Object as PropType<DocumentState>, required: true },
    connection: { type: Object as PropType<OfficeConnection>, required: true },
    channelEpoch: { type: Number, required: true },
    playing: { type: Boolean, required: true },
    suspended: { type: Boolean, required: true },
    failed: { type: Boolean, required: true },
    visible: { type: Boolean, required: true },
    zoom: { type: Number, required: true },
    viewport: { type: Object as PropType<Ref<HTMLDivElement | null>>, required: true },
    documentElement: { type: Object as PropType<Ref<HTMLDivElement | null>>, required: true },
    previewLayer: { type: Object as PropType<Ref<HTMLDivElement | null>>, required: true },
    rows: { type: Object as PropType<Ref<HTMLDivElement | null>>, required: true },
    columns: { type: Object as PropType<Ref<HTMLDivElement | null>>, required: true },
    contentView: { type: Object as PropType<Ref<FrameContentView | undefined>>, required: true },
    controls: { type: Object as PropType<Ref<DocumentSurfaceControls | undefined>>, required: true },
    send: { type: Object as PropType<Pick<OfficeDocumentActions, 'viewport' | 'values' | 'playback' | 'pagePreview'>>, required: true },
    paint: { type: Function as PropType<(value: Omit<OfficePaintRequest, 'frame'>, generation: number) => Promise<void>>, required: true },
    failure: { type: Function as PropType<(error: unknown) => void>, required: true },
    waiting: { type: Function as PropType<(value: boolean) => void>, required: true },
    initial: { type: Function as PropType<(value: boolean) => void>, required: true },
    pageReady: { type: Function as PropType<(index: number | undefined) => void>, required: true },
    size: { type: Function as PropType<(value: { width: number; height: number }) => void>, required: true },
    t: { type: Function as PropType<ViewProps['t']>, required: true },
  },
  setup(props) {
    const element = ref<HTMLDivElement | null>(null)
    let sync: () => void = () => {}
    let tail: Promise<void> = Promise.resolve()
    let pageCache: ProgressivePages | undefined
    let stopSurface: (() => void) | undefined

    watch(
      () => [props.document.id, props.connection] as const,
      () => {
        void pageCache?.dispose()
        pageCache = undefined
      },
    )

    onBeforeUnmount(() => {
      stopSurface?.()
      stopSurface = undefined
      void pageCache?.dispose()
      pageCache = undefined
    })

    const mountSurface = (): void => {
      stopSurface?.()
      stopSurface = undefined
      const mount = element.value
      const scroll = props.viewport.value
      const documentElement = props.documentElement.value
      if (mount === null || scroll === null || documentElement === null) return
      const session = props.connection.frameForwardingSession(props.document.id)
      if (session === undefined || props.suspended) return
      const mountLifetime = new AbortController()
      let disposed = false
      let removeEvents = (): void => {}
      let detach = (): void => {}
      let renderer: ViewportRenderer | undefined
      let creditWaiting = false
      let pages: ProgressivePages | undefined
      let headers: SheetHeaders | undefined
      let playback: ReturnType<typeof session.startPlayback> | undefined
      let stopping: Promise<void> | undefined
      let syncing: Promise<void> | undefined
      let key = ''
      let headerVersion = 0
      let syncedHeaders = -1
      let view: FrameContentView | undefined
      let connection: FrameConnectionId | undefined
      let playbackSize = ''
      let paintRatio: { pixelSize: number; twipSize: number } | undefined
      let contentScale: string | undefined
      let previewClip: { layer: HTMLDivElement; rectangles: string; zoom: number; value: string } | undefined
      const playbackStyles: Partial<Record<'width' | 'height' | 'left' | 'top', string>> = {}
      const setPlaybackStyle = (property: keyof typeof playbackStyles, value: string): void => {
        if (playbackStyles[property] === value) return
        mount.style[property] = value
        playbackStyles[property] = value
      }
      const report = (error: unknown): void => { if (!disposed) props.failure(error) }
      const dimensions = (): { pixelWidth: number; pixelHeight: number } => {
        const size = props.document.info
        const ratio = Math.min(scroll.clientWidth / size.width, scroll.clientHeight / size.height)
        const width = Math.max(1, size.width * ratio)
        const height = Math.max(1, size.height * ratio)
        setPlaybackStyle('width', `${width}px`)
        setPlaybackStyle('height', `${height}px`)
        setPlaybackStyle('left', `${(scroll.clientWidth - width) / 2}px`)
        setPlaybackStyle('top', `${(scroll.clientHeight - height) / 2}px`)
        const density = Math.min(devicePixelRatio, MAX_OFFICE_PIXEL_DIMENSION / width, MAX_OFFICE_PIXEL_DIMENSION / height)
        return { pixelWidth: Math.max(1, Math.round(width * density)), pixelHeight: Math.max(1, Math.round(height * density)) }
      }
      const demand = (currentView: FrameContentView) => ({
        view: currentView,
        width: mount.clientWidth || mount.getBoundingClientRect().width,
        height: mount.clientHeight || mount.getBoundingClientRect().height,
        deviceScale: devicePixelRatio,
        document: props.document.info,
        part: props.document.info.part,
        visible: props.visible && globalThis.document.visibilityState === 'visible',
      })
      const visible = (currentView: FrameContentView): Rect => ({
        x: currentView.x,
        y: currentView.y,
        width: demand(currentView).width / currentView.scale,
        height: demand(currentView).height / currentView.scale,
      })
      const syncViewport = (): Promise<void> => syncing ??= (async () => {
        while (view !== undefined && !disposed && !props.failed && demand(view).visible) {
          const current = demand(view)
          const plan = renderWindow(current, props.document.rendering.overscanViewports)
          const ratio = paintRatio ?? { pixelSize: plan.pixelWidth, twipSize: plan.window.width }
          const viewport = documentViewport(
            {
              scrollLeft: Math.max(0, view.x) * view.scale,
              scrollTop: Math.max(0, view.y) * view.scale,
              clientWidth: current.width,
              clientHeight: current.height,
            },
            view.scale * 15,
            ratio,
          )
          const nextKey = JSON.stringify(viewport)
          const version = headerVersion
          const changed = nextKey !== key
          if (!changed && (headers === undefined || version === syncedHeaders)) return
          if (changed) {
            await props.send.viewport(viewport)
            key = nextKey
          }
          if (disposed) return
          if (headers !== undefined) {
            const reply = await props.send.values({ command: 'ViewRowColumnHeaders', area: viewport })
            if (!disposed && version === headerVersion) {
              headers.update(JSON.parse(reply.value), ratio.pixelSize / (ratio.twipSize * view.scale))
              syncedHeaders = version
            }
          }
        }
      })().finally(() => { syncing = undefined })

      const updatePages = (): void => {
        if (view === undefined || pages === undefined) return
        const part = props.document.info.part
        const window = session.rx.submittedWindow
        pages.content(window, visible(view))
        if (demand(view).visible && !props.failed) {
          const info = props.document.info
          const partial = window !== undefined && (window.width < info.width || window.height < info.height)
          pages.viewport(visiblePage(pages.pages, view.y, part), props.zoom, part, creditWaiting || partial)
        } else {
          void pages.pause()
        }
      }

      const mountPart = props.document.info.part
      const refresh = (): void => {
        if (disposed) return
        if (!props.playing && props.document.info.part !== mountPart) return
        session.setVisible(props.visible)
        if (props.playing) {
          const size = dimensions()
          const sizeKey = JSON.stringify(size)
          if (playback !== undefined && sizeKey !== playbackSize) {
            playbackSize = sizeKey
            void playback.resize(size.pixelWidth, size.pixelHeight).catch(report)
          }
          return
        }
        view = measureContentView(mount, documentElement, props.zoom)
        props.contentView.value = view
        const scale = String(view.scale)
        if (contentScale !== scale) {
          documentElement.style.setProperty('--office-content-scale', scale)
          contentScale = scale
        }
        renderer?.enable(!props.failed && !props.suspended)
        renderer?.update(demand(view))
        headers?.scroll(view.x * view.scale, view.y * view.scale)
        if (pages !== undefined) {
          if (props.document.info.documentType === 'text') {
            const layer = props.previewLayer.value
            if (layer === null) return
            const rectangles = props.document.info.rectangles
            const zoom = props.zoom
            if (previewClip?.layer !== layer || previewClip.rectangles !== rectangles || previewClip.zoom !== zoom) {
              const value = pageClipPath(rectangles, zoom)
              if (previewClip?.layer !== layer || previewClip.value !== value) layer.style.clipPath = value
              previewClip = { layer, rectangles, zoom, value }
            }
          }
          updatePages()
        }
        void syncViewport().catch(report)
      }

      const resize = (): void => {
        if (disposed) return
        props.size({ width: scroll.clientWidth, height: scroll.clientHeight })
        refresh()
      }

      const starting = tail.then(() => {
        if (disposed) return
        props.initial(true)
        if (props.playing) {
          dimensions()
          removeEvents = session.rx.onEvent((event) => {
            if (event.kind === 'failure' || (event.kind === 'error' && event.connectionId === session.rx.connectionId)) {
              report(new Error(event.error))
            }
          })
          playback = session.startPlayback(
            mount,
            (control, signal) => props.send.playback(session, control, signal),
            report,
            (value) => { props.waiting(value) },
            props.visible,
          )
          void playback.ready.catch(report)
        } else {
          for (const property of ['left', 'top', 'width', 'height']) mount.style.removeProperty(property)
          detach = session.mount(mount, report, props.visible)
          if (props.rows.value !== null && props.columns.value !== null) {
            headers = new SheetHeaders(
              props.rows.value,
              props.columns.value,
              (row, label) => props.t(row ? 'selectRow' : 'selectColumn', { label }),
            )
          }
          renderer = new ViewportRenderer(props.document.rendering, session.frameTimeoutMs, {
            setView: (value) => { session.setContentView(value) },
            setWindow: value => session.rx.setContentWindow(value),
            viewport: () => session.rx.viewport,
            ready: () => session.ready(mountLifetime.signal),
            paint: async (value, generation) => {
              paintRatio = { pixelSize: value.pixelWidth, twipSize: value.width }
              await syncViewport()
              const { part, ...area } = value
              if (!disposed) {
                await props.paint(
                  props.document.info.documentType === 'presentation' && part !== undefined ? { ...area, part } : area,
                  generation,
                )
              }
            },
            retry: error => props.connection.engineViewportStale(error) ? 'stale' : props.connection.frameWaitExpired(error) ? 'credit' : undefined,
            rebuild: () => session.trim(mountLifetime.signal),
            waiting: (value) => {
              if (disposed) return
              props.waiting(value)
              if (creditWaiting !== value) {
                creditWaiting = value
                updatePages()
              }
            },
            failure: report,
          })
          if (pageCache === undefined && props.previewLayer.value !== null) {
            props.pageReady(undefined)
            const pagination = previewPages(props.document.info)
            if (pagination.length !== 0) {
              pageCache = new ProgressivePages(
                props.previewLayer.value,
                pagination,
                props.document.rendering.maxPagePreviewBytes,
                async (page, pixelWidth, pixelHeight) => {
                  const reply = await props.send.pagePreview({ ...page, pixelWidth, pixelHeight })
                  if (typeof reply.width !== 'number' || typeof reply.height !== 'number' || !(reply.rgba instanceof Uint8Array)) {
                    throw new Error('Invalid Office page response.')
                  }
                  return { width: reply.width, height: reply.height, rgba: reply.rgba }
                },
                (index) => { props.pageReady(index) },
                (error) => { props.failure(error) },
              )
            }
          }
          pages = pageCache
          removeEvents = session.rx.onEvent((event) => {
            switch (event.kind) {
              case 'viewport': renderer?.viewportChanged(); break
              case 'state':
                if (event.channel.state === 'connected' && connection !== event.channel.connectionId) {
                  connection = event.channel.connectionId
                  renderer?.invalidate()
                }
                break
              case 'content':
                renderer?.content(session.rx.submittedWindow)
                props.initial(event.submittedGeneration === undefined)
                if (event.submittedGeneration !== undefined) {
                  renderer?.presented()
                  props.waiting(false)
                }
                if (props.document.info.documentType === 'presentation') updatePages()
                else if (view !== undefined) pages?.content(session.rx.submittedWindow, visible(view))
                break
              case 'error':
                if (event.source !== 'presentation') report(new Error(event.error))
                else if (event.connectionId === session.rx.connectionId) renderer?.presentationFailed(new Error(event.error))
                break
              case 'failure': report(new Error(event.error)); break
              default: assertNever(event, 'Office frame event')
            }
          })
        }
        resize()
      }).catch(report)

      sync = refresh
      const observer = new ResizeObserver(resize)
      observer.observe(scroll)
      observer.observe(documentElement)
      observer.observe(mount)
      scroll.addEventListener('scroll', refresh, { passive: true })
      globalThis.document.addEventListener('visibilitychange', refresh)
      const controls: DocumentSurfaceControls = {
        refresh,
        invalidate: area => renderer?.invalidate(area),
        headers: () => { headerVersion++; void syncViewport().catch(report) },
        stop: () => {
          if (stopping !== undefined) return stopping
          disposed = true
          const rendererStopped = renderer?.stop()
          mountLifetime.abort()
          observer.disconnect()
          scroll.removeEventListener('scroll', refresh)
          globalThis.document.removeEventListener('visibilitychange', refresh)
          removeEvents()
          detach()
          stopping = Promise.all([starting, rendererStopped, pages?.pause(), syncing, playback?.stop()]).then(() => {})
          tail = stopping.catch(() => {})
          return stopping
        },
      }
      props.controls.value = controls
      stopSurface = () => {
        sync = () => {}
        props.controls.value = undefined
        void controls.stop().catch((error: unknown) => { console.warn('Office display cleanup failed.', error) })
      }
    }

    onMounted(() => { mountSurface() })
    watch(
      () => [
        props.document.id,
        props.channelEpoch,
        props.playing ? undefined : props.document.info.part,
        props.playing,
        props.suspended,
        props.connection,
      ] as const,
      () => { void nextTick(mountSurface) },
    )
    watch(
      () => [props.zoom, props.document.info, props.visible, props.failed] as const,
      () => { void nextTick(() => { sync() }) },
      { flush: 'post' },
    )

    return () => h('div', { ref: element, class: css.frameMount, 'data-office-surface': '' })
  },
})
