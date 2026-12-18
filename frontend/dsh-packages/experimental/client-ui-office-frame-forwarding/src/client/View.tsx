/** Native preview, zoom, scroll, playback, and document lifetime of one Office tab. */
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { remoteErrorOf } from '@deepseek-ai/dsh-typert-protocol'
import { assertNever } from '@deepseek-ai/dsh-util-values'
import {
  computed, defineComponent, Fragment, h, nextTick, onBeforeUnmount, onMounted, ref, Teleport, useId, watch,
} from 'vue'
import type { PropType } from 'vue'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { StateDot, ZoomControls, useModalLayer } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useFloatingToolbar } from './primitives/use-floating-toolbar.ts'
import type {} from '@deepseek-ai/dsh-client-resources/client'
import type {} from '@deepseek-ai/dsh-api-workspace-files/client'
import { parseFileAddress } from '@deepseek-ai/dsh-util-workspace-path'
import {
  OfficeChannelError, OfficeConnection, type OfficeOpenFields, type OfficeRenderStop,
  type OfficeViewEvent,
} from './connection.ts'
import { exitElementFullscreen, isOccludedByFullscreen, requestElementFullscreen } from './fullscreen.ts'
import { bindPinchZoom, fitZoom, restoreZoomAnchor } from './zoom.ts'
import { bindTouchSelection } from './touch-selection.ts'
import { OfficeInput } from './input.ts'
import { previewPages } from './progressive.ts'
import { DocumentSurface, type DocumentSurfaceControls } from './DocumentSurface.tsx'
import type { FrameContentView } from '@deepseek-ai/dsh-frame-forwarding/client'
import { ToolbarButton, type OfficeAction } from './ToolbarButton.tsx'
import { SheetTabs } from './SheetTabs.tsx'
import { parseCallbackRectangle } from './selection.ts'
import type { PresentationAction } from './presentation-store.ts'
import type { TabId } from '@deepseek-ai/dsh-client-ui-dockkit/client'
import { usePreviewInteraction } from './usePreviewInteraction.tsx'
import type { OfficeDocumentInfo, OfficeLoadingStage, OfficeDocumentId, OfficePaintRequest, OfficeOpenedDocument, Rect } from '../types.ts'
import css from './Editor.module.css'

/** Open document metadata and its validated Host rendering configuration. */
export interface DocumentState {
  rendering: OfficeOpenedDocument['rendering']
  id: OfficeDocumentId
  info: OfficeDocumentInfo
}

function renderPageGaps(pages: readonly Rect[]) {
  let bottom = 0
  return h(
    'div',
    { class: css.pageGaps, 'data-office-page-gaps': '', 'aria-hidden': 'true' },
    pages.toSorted((a, b) => a.y - b.y).map((page, index) => {
      const top = bottom
      bottom = Math.max(bottom, page.y + page.height)
      if (index === 0 || page.y <= top) return null
      return h('div', {
        key: page.y,
        class: css.pageGap,
        'data-office-page-gap': '',
        style: {
          top: `calc(${top}px * var(--office-content-scale))`,
          height: `calc(${page.y - top}px * var(--office-content-scale))`,
        },
      })
    }),
  )
}

/** Native editor slot props and its plugin-owned connection. */
export type Props = Pick<PropsRuntime<'sidebar.right.pane.tab'>, 'useTabInfo' | 'useResource'> & PropsLocale<'desktopOffice'> & {
  revision: number
  connection: OfficeConnection
  registerPresentation?: ((tab: TabId, action: PresentationAction) => () => void) | undefined
  onFailure?: ((error: unknown) => void) | undefined
  onLoaded?: ((version: string) => void) | undefined
}

/** Display the current file without placing transient content in Session state. */
export const OfficeView = defineComponent({
  name: 'OfficeView',
  props: {
    useTabInfo: { type: Function as PropType<Props['useTabInfo']>, required: true },
    useResource: { type: Function as PropType<Props['useResource']>, required: true },
    t: { type: Function as PropType<Props['t']>, required: true },
    revision: { type: Number, required: true },
    connection: { type: Object as PropType<OfficeConnection>, required: true },
    registerPresentation: { type: Function as PropType<Props['registerPresentation']>, default: undefined },
    onFailure: { type: Function as PropType<Props['onFailure']>, default: undefined },
    onLoaded: { type: Function as PropType<Props['onLoaded']>, default: undefined },
  },
  setup(props) {
    const { tab } = props.useTabInfo()
    const viewTarget = globalThis.document.createElement('div')
    const occluded = ref(isOccludedByFullscreen(viewTarget))
    let holdingFullscreen = false
    const visibleState = () => tab.visible && !occluded.value
    const partPanelId = useId()

    const document = ref<DocumentState>()
    const failure = ref<string>()
    const renderStop = ref<{ kind: Exclude<OfficeRenderStop, 'recovering'>; message: string }>()
    let fallbackReported = false
    let onExpiry: (() => void) | undefined
    const leaseOffline = ref(false)
    const reconnecting = ref(false)
    const waitingForFrames = ref(false)
    const channelEpoch = ref(0)
    let retryScroll: { left: number; top: number } | undefined
    const zoom = ref(1)
    const fit = ref<'width' | 'page'>()
    let reloadPosition: { type: OfficeDocumentInfo['documentType']; left: number; top: number; part: number; zoom: number; fit: 'width' | 'page' | undefined } | undefined
    const previewLayer = ref<HTMLDivElement | null>(null)
    const readyPages = ref<ReadonlySet<number>>(new Set())
    let zoomAnchor: { x: number; y: number; left: number; top: number } | undefined
    const contentView = ref<FrameContentView>()
    const documentElement = ref<HTMLDivElement | null>(null)
    const surface = ref<DocumentSurfaceControls>()
    const viewportSize = ref({ width: 1, height: 1 })
    const fitSize = ref({ width: 1, height: 1 })
    let viewportMeasurement: {
      element: HTMLDivElement
      bounds: { width: number; height: number }
      size: { width: number; height: number }
      fit: { width: number; height: number }
    } | undefined
    const floating = useFloatingToolbar()
    const playbackControls = ref<HTMLDivElement | null>(null)
    const playing = ref(false)
    const viewMount = ref<HTMLDivElement | null>(null)
    const editor = ref<HTMLDivElement | null>(null)
    const presenting = computed(() => playing.value && tab.visible)

    let playingFlag = false
    const transitioningPlayback = ref(false)
    const playbackTransition = ref<'starting' | 'stopping' | undefined>()
    let playbackTask: Promise<void> | undefined
    let playbackStopRequested = false
    let stopPresentation: (() => Promise<void>) | undefined
    let mounted = true
    const paused = ref(false)
    const operationBusy = ref(false)
    const busy = computed(() => operationBusy.value || transitioningPlayback.value)
    const viewport = ref<HTMLDivElement | null>(null)
    const canvas = ref<HTMLCanvasElement | null>(null)
    const rowHeaders = ref<HTMLDivElement | null>(null)
    const columnHeaders = ref<HTMLDivElement | null>(null)
    const inputQueue = ref(new OfficeInput())
    const settling = ref(false)
    let opening: Promise<OfficeOpenedDocument | undefined> | undefined
    let openingGeneration = 0
    const loadingStage = ref<OfficeLoadingStage>()
    const initialPaint = ref(true)
    let partTarget: number | undefined

    const update = (info: OfficeDocumentInfo): void => {
      const previous = document.value
      if (previous === undefined || previous.info === info) return
      document.value = { ...previous, info }
    }
    const openDocumentId = (): OfficeDocumentId => {
      const doc = document.value
      if (doc === undefined) throw new Error('Office is loading.')
      return doc.id
    }
    const request = computed(() => props.connection.document(openDocumentId, undefined, update))
    const send = computed(() => props.connection.document(openDocumentId, work => inputQueue.value.send(work), update))

    const paint = (value: Omit<OfficePaintRequest, 'frame'>, generation: number) =>
      inputQueue.value.send(async () => {
        if (renderStop.value !== undefined || (value.part !== undefined && value.part !== document.value?.info.part)) return
        await props.connection.requestFrame(openDocumentId(), value, generation)
      })

    const pageReady = (index: number | undefined): void => {
      readyPages.value = index === undefined ? new Set() : new Set([...readyPages.value, index])
    }

    const measureSize = (value: { width: number; height: number }): void => {
      const scroll = viewport.value
      if (scroll === null) return
      const bounds = scroll.getBoundingClientRect()
      const previous = viewportMeasurement
      const sameBox = previous?.element === scroll && previous.bounds.width === bounds.width && previous.bounds.height === bounds.height
      const fitted = sameBox
        ? { width: Math.min(previous.fit.width, value.width), height: Math.min(previous.fit.height, value.height) }
        : value
      if (previous?.size.width !== value.width || previous.size.height !== value.height) viewportSize.value = value
      if (previous?.fit.width !== fitted.width || previous.fit.height !== fitted.height) fitSize.value = fitted
      viewportMeasurement = { element: scroll, bounds, size: value, fit: fitted }
    }

    const leavePlayback = (): void => {
      const exitFullscreen = playingFlag
      playingFlag = false
      playing.value = false
      paused.value = false
      if (exitFullscreen) {
        void exitElementFullscreen(viewTarget).catch((err: unknown) => {
          console.error('Office fullscreen exit failed.', err)
        })
      }
    }

    const failRendering = (error: unknown): void => {
      if (remoteErrorOf(error)?.code === 'office/document-expired' && document.value !== undefined) {
        onExpiry?.()
        return
      }
      const kind = props.connection.renderStop(error)
      if (kind === 'recovering' || fallbackReported || !mounted) return
      playbackStopRequested = true
      const message = error instanceof Error ? error.message : String(error)
      renderStop.value = { kind, message }
      leavePlayback()
      if (kind === 'fallback') {
        fallbackReported = true
        props.onFailure?.(error)
      }
    }

    const failAction = (error: unknown): void => {
      failure.value = error instanceof Error ? error.message : String(error)
    }

    const action = (operation: () => Promise<unknown>): void => {
      void operation().then(
        () => { failure.value = undefined },
        failAction,
      )
    }

    const zoomTo = (value: number): void => {
      if (settling.value) return
      fit.value = undefined
      zoom.value = value
    }

    const selectPart = (part: number): void => {
      if (settling.value || playbackTransition.value !== undefined || renderStop.value !== undefined) return
      partTarget = part
      action(async () => {
        try { await send.value.part(part) }
        finally { if (partTarget === part) partTarget = undefined }
      })
    }

    const stepPart = (direction: -1 | 1): void => {
      const doc = document.value as DocumentState
      const parts = doc.info.parts
      const position = parts.findIndex(part => part.index === (partTarget ?? doc.info.part))
      const next = parts[position + direction]
      if (next !== undefined) selectPart(next.index)
    }

    const open = async (retryExpired = true): Promise<void> => {
      const active = (): boolean => mounted && !tab.signal.aborted
      if (!active()) return
      failure.value = undefined
      leaseOffline.value = false
      renderStop.value = undefined
      loadingStage.value = undefined
      initialPaint.value = true
      const generation = ++openingGeneration
      const file = parseFileAddress(tab.contentId)
      if (file?.scope !== 'session') throw new Error('Office requires a session file address.')
      const reqFields: OfficeOpenFields = {
        address: tab.contentId,
        owner: tab.id,
        revision: props.revision,
        sessionId: file.sessionId as SessionId,
        path: file.path,
      }
      const progress = (stage: OfficeLoadingStage): void => {
        if (active() && openingGeneration === generation) loadingStage.value = stage
      }
      const attempt = props.connection.open(reqFields, progress).catch((error: unknown) => {
        if (remoteErrorOf(error)?.code !== 'office/document-expired' || !retryExpired || !active()) throw error
        return props.connection.open(reqFields, progress)
      })
      opening = attempt.catch(() => undefined)
      const reply = await attempt
      if (!active() || openingGeneration !== generation) return
      const state: DocumentState = {
        rendering: reply.rendering, id: reply.documentId, info: reply.info,
      }
      const position = reloadPosition
      if (position?.type === state.info.documentType) {
        if (state.info.documentType === 'presentation') {
          const part = Math.min(position.part, state.info.parts.length - 1)
          state.info = (await props.connection.document(() => state.id).part(part)).info
        }
        zoom.value = position.zoom
        fit.value = position.fit
        retryScroll = { left: position.left * position.zoom / 15, top: position.top * position.zoom / 15 }
      } else {
        fit.value = state.info.documentType === 'text' ? 'width' : state.info.documentType === 'presentation' ? 'page' : undefined
      }
      partTarget = undefined
      document.value = state
      props.onLoaded?.(reply.version)
    }

    const interaction = usePreviewInteraction({
      documentType: () => document.value?.info.documentType,
      t: props.t,
      request: request.value,
      send: send.value,
      inputQueue,
      busy: () => busy.value,
      action,
      failAction,
      renderFailure: () => renderStop.value?.message,
      playing: () => playing.value,
      contentView: () => contentView.value,
      settling,
      playbackTransition,
    })

    onMounted(() => {
      viewMount.value?.append(viewTarget)
      viewTarget.className = `${presenting.value ? css.presentationLayer : css.viewMount}`
    })
    onBeforeUnmount(() => {
      mounted = false
      playbackStopRequested = true
      viewTarget.remove()
    })
    watch(presenting, (val) => {
      viewTarget.className = `${val ? css.presentationLayer : css.viewMount}`
    })

    watch(
      () => [props.connection, tab.signal, props.revision] as const,
      (_val, _prev, onCleanup) => {
        const close = props.connection.ownView(async () => {
          mounted = false
          const opened = opening
          ++openingGeneration
          playbackStopRequested = true
          try { await surface.value?.stop() }
          catch (error) { console.warn('Office display cleanup failed.', error) }
          try { await playbackTask }
          catch { /* playback action reports failure */ }
          try { await exitElementFullscreen(viewTarget) }
          catch (error) { console.error('Office fullscreen exit failed.', error) }
          await inputQueue.value.send(async () => {
            const reply = await opened
            if (typeof reply?.documentId === 'string') await props.connection.release(reply.documentId)
          }).catch((error: unknown) => { console.error('Office checkpoint release failed', error) })
        })
        if (close === undefined) return
        mounted = true
        action(() => open().catch(failRendering))
        const release = (): void => { void close() }
        tab.signal.addEventListener('abort', release, { once: true })
        onCleanup(() => {
          tab.signal.removeEventListener('abort', release)
          release()
        })
      },
      { immediate: true },
    )

    watch(
      () => props.connection,
      (conn, _prev, onCleanup) => {
        const listener = (reply: OfficeViewEvent): void => {
          if (reply.documentId !== document.value?.id) return
          const event = reply.event
          if (event.kind === 'lease') {
            leaseOffline.value = !event.connected
            return
          }
          if (event.kind === 'expired') {
            onExpiry?.()
            return
          }
          if (event.kind === 'channel') {
            switch (event.state) {
              case 'recovering':
                reconnecting.value = true
                return
              case 'reconnected':
                reconnecting.value = false
                leavePlayback()
                renderStop.value = undefined
                channelEpoch.value += 1
                return
              case 'paused':
              case 'unavailable':
                reconnecting.value = false
                failRendering(new OfficeChannelError(event.state, event.message ?? ''))
                return
              default:
                assertNever(event.state)
            }
          }
          if (event.kind === 'failure') {
            failRendering(event.error)
            return
          }
          if (event.kind === 'presentation') {
            const active = document.value
            if (active !== undefined && event.part !== active.info.part) {
              update({ ...active.info, part: event.part })
            }
            if (event.ended) action(async () => { await stopPresentation?.() })
            return
          }
          const payload = event.payload
          if (event.type === 0) surface.value?.invalidate(parseCallbackRectangle(payload))
          if (event.type === 33 || event.type === 50) surface.value?.headers()
          if (event.type === 13 || event.type === 14) {
            surface.value?.invalidate()
            action(() => send.value.info())
          }
          interaction.callback(event)
        }
        conn.listeners.add(listener)
        onCleanup(() => { conn.listeners.delete(listener) })
      },
      { immediate: true },
    )

    onMounted(() => {
      const doc = viewTarget.ownerDocument
      const onFullscreenChange = (): void => {
        const isHolder = doc.fullscreenElement === viewTarget
        occluded.value = isOccludedByFullscreen(viewTarget)
        if (holdingFullscreen && !isHolder) {
          action(async () => { await stopPresentation?.() })
        }
        holdingFullscreen = isHolder
      }
      onFullscreenChange()
      doc.addEventListener('fullscreenchange', onFullscreenChange)
      onBeforeUnmount(() => { doc.removeEventListener('fullscreenchange', onFullscreenChange) })
    })

    watch([() => document.value?.id, () => tab.visible], () => {
      if (document.value === undefined || tab.visible || !playingFlag) return
      void exitElementFullscreen(viewTarget).catch((err: unknown) => { console.error('Office fullscreen exit failed.', err) })
    })
    watch([() => document.value?.id, playing], () => {
      if (canvas.value !== null && playing.value) canvas.value.focus({ preventScroll: true })
    }, { flush: 'post' })

    watch(() => document.value?.id, () => {
      void nextTick(() => {
        const retained = retryScroll
        if (retained !== undefined && viewport.value !== null) {
          viewport.value.scrollLeft = retained.left
          viewport.value.scrollTop = retained.top
          retryScroll = undefined
        }
      })
    }, { flush: 'post' })

    watch(
      () => [fit.value, playing.value, fitSize.value.width, fitSize.value.height, document.value?.info.width, document.value?.info.height] as const,
      () => {
        void nextTick(() => {
          const scroll = viewport.value
          const doc = document.value
          if (!scroll || !doc || !fit.value || playing.value || fitSize.value.width <= 1 || fitSize.value.height <= 1) return
          const style = getComputedStyle(scroll)
          zoom.value = fitZoom(
            doc.info,
            {
              width: fitSize.value.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
              height: fitSize.value.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
            },
            fit.value,
          )
        })
      },
      { flush: 'post' },
    )

    watch(zoom, () => {
      void nextTick(() => {
        const scroll = viewport.value
        const anchor = zoomAnchor
        if (scroll && anchor) {
          restoreZoomAnchor(scroll, zoom.value, anchor)
          zoomAnchor = undefined
        }
        surface.value?.refresh()
      })
    }, { flush: 'post' })

    watch(
      () => [document.value?.id, playing.value, tab.visible, viewport.value] as const,
      ([docId, isPlaying, isVisible, scroll], _prev, onCleanup) => {
        if (!scroll || !docId || isPlaying || !isVisible) return
        const unbind = bindPinchZoom(
          scroll,
          () => ({ zoom: zoom.value, enabled: !settling.value && playbackTransition.value === undefined }),
          (next, anchor) => {
            floating.show()
            floating.scheduleHide()
            zoomAnchor = anchor
            fit.value = undefined
            zoom.value = next
          },
        )
        onCleanup(unbind)
      },
      { flush: 'post' },
    )

    watch(
      () => [document.value?.id, playing.value, tab.visible, renderStop.value, viewport.value, canvas.value] as const,
      ([docId, isPlaying, isVisible, stopVal, scroll, target], _prev, onCleanup) => {
        if (!scroll || !target || !docId || isPlaying || !isVisible || stopVal !== undefined) return
        const unbind = bindTouchSelection(scroll, {
          target,
          enabled: () => !tab.signal.aborted && !settling.value && playbackTransition.value === undefined,
          pointer: (touch, type) => {
            interaction.pointer({
              currentTarget: target,
              clientX: touch.clientX,
              clientY: touch.clientY,
              detail: 1,
              buttons: 1,
              shiftKey: false,
              ctrlKey: false,
              metaKey: false,
              altKey: false,
              preventDefault: () => {},
            }, type)
          },
          release: () => {
            if (mounted && !tab.signal.aborted) interaction.cancelPointer()
          },
        }, { holdMs: 450, movementTolerance: 8 })
        onCleanup(unbind)
      },
      { flush: 'post' },
    )

    watch(
      () => [document.value?.id, document.value?.info.documentType, playing.value, tab.visible, viewport.value] as const,
      ([docId, docType, isPlaying, isVisible, scroll], _prev, onCleanup) => {
        if (!scroll || !docId || docType !== 'presentation' || isPlaying || !isVisible) return
        let lastWheel = -Infinity
        const navigate = (event: WheelEvent): void => {
          if (event.ctrlKey || event.metaKey || event.deltaY === 0 || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
          event.preventDefault()
          if (settling.value) return
          const now = performance.now()
          if (now - lastWheel > 300) stepPart(event.deltaY > 0 ? 1 : -1)
          lastWheel = now
        }
        scroll.addEventListener('wheel', navigate, { passive: false })
        onCleanup(() => { scroll.removeEventListener('wheel', navigate) })
      },
      { flush: 'post' },
    )

    watch(() => [document.value?.info.width, document.value?.info.height] as const, () => {
      surface.value?.refresh()
    })

    const reload = (expired = false): void => {
      if (settling.value) return
      settling.value = true
      operationBusy.value = true
      action(async () => {
        try {
          if (document.value === undefined) await opening
          const scroll = viewport.value
          const state = document.value
          if (scroll !== null && state !== undefined) {
            reloadPosition = {
              type: state.info.documentType,
              left: scroll.scrollLeft * 15 / zoom.value,
              top: scroll.scrollTop * 15 / zoom.value,
              part: state.info.part,
              zoom: zoom.value,
              fit: fit.value,
            }
          }
          if (state !== undefined) {
            let retired = expired
            if (!retired) {
              try { await stopPresentation?.() }
              catch (error) {
                if (remoteErrorOf(error)?.code !== 'office/document-expired') throw error
                retired = true
              }
            }
            if (retired) {
              playbackStopRequested = true
              leavePlayback()
            }
            const stopped = surface.value?.stop()
            document.value = undefined
            interaction.reset()
            if (retired) {
              await Promise.allSettled([playbackTask, stopped])
              await inputQueue.value.send(() => props.connection.release(state.id, 'expired'))
                .catch((error: unknown) => { console.warn('Office expired receiver cleanup failed.', error) })
            } else {
              await stopped
              await inputQueue.value.send(() => props.connection.release(state.id))
            }
          }
          await open(!expired)
        } catch (error) {
          failRendering(error)
        } finally {
          settling.value = false
          operationBusy.value = false
          surface.value?.refresh()
        }
      })
    }

    onExpiry = () => { if (mounted && !tab.signal.aborted) reload(true) }
    onMounted(() => {
      const unbind = tab.actions.bindCommands({ refresh: reload })
      onBeforeUnmount(unbind)
    })

    const play = (): Promise<void> => {
      if (playbackTransition.value !== undefined) return playbackTask as Promise<void>
      if (playingFlag || settling.value || viewport.value === null || document.value === undefined) return Promise.resolve()
      const fullscreen = requestElementFullscreen(viewTarget)
      void fullscreen.catch(() => {})
      playbackTransition.value = 'starting'
      playbackStopRequested = false
      transitioningPlayback.value = true
      const stopped = surface.value?.stop()
      const operation = (async () => {
        let started = false
        let entered = false
        let committed = false
        const cancelled = (): boolean => !mounted || tab.signal.aborted || !visibleState() || playbackStopRequested
        try {
          await fullscreen
          entered = true
          await stopped
          if (cancelled()) return
          started = await inputQueue.value.send(async () => {
            const size = document.value?.info
            if (cancelled() || size === undefined) return false
            const scale = Math.min(
              (screen.width * devicePixelRatio) / size.width,
              (screen.height * devicePixelRatio) / size.height,
              4096 / size.width,
              4096 / size.height,
            )
            await request.value.presentation({
              action: 'start',
              pixelWidth: Math.min(4096, Math.round(size.width * scale)),
              pixelHeight: Math.min(4096, Math.round(size.height * scale)),
              part: size.part,
            })
            return true
          })
          if (!started || cancelled()) return
          playingFlag = true
          playing.value = true
          paused.value = false
          committed = true
        } finally {
          if (!committed) {
            if (started && !tab.signal.aborted) {
              try { await send.value.presentation({ action: 'stop' }) } catch (error) { failRendering(error) }
            }
            if (entered) {
              try { await exitElementFullscreen(viewTarget) } catch (error) { failRendering(error) }
            }
          }
          playbackTransition.value = undefined
          if (mounted) {
            if (!committed) channelEpoch.value += 1
            transitioningPlayback.value = false
          }
        }
      })()
      playbackTask = operation
      return operation
    }

    const stop = (): Promise<void> => {
      if (playbackTransition.value !== undefined) {
        playbackStopRequested = true
        return playbackTask as Promise<void>
      }
      if (!playingFlag) return Promise.resolve()
      playbackTransition.value = 'stopping'
      transitioningPlayback.value = true
      const stopped = surface.value?.stop()
      const operation = (async () => {
        let nativeStopped = false
        try {
          try { await stopped } finally {
            try {
              const part = (document.value as DocumentState).info.part
              await send.value.presentation({ action: 'stop' })
              nativeStopped = true
              playingFlag = false
              try { await send.value.part(part) }
              catch (error) { failRendering(error); throw error }
            } finally {
              await exitElementFullscreen(viewTarget)
            }
          }
        } finally {
          if (nativeStopped) {
            playingFlag = false
            playing.value = false
            paused.value = false
            interaction.focus()
          }
          playbackTransition.value = undefined
          if (mounted) transitioningPlayback.value = false
        }
      })()
      playbackTask = operation
      return operation
    }
    stopPresentation = stop

    watch(
      () => [
        props.registerPresentation,
        tab.id,
        document.value?.info.documentType === 'presentation',
        playing.value,
        busy.value || renderStop.value !== undefined || transitioningPlayback.value,
      ] as const,
      ([register, tabId, isPres, isPlaying, playDisabled], _prev, onCleanup) => {
        if (!isPres || isPlaying || register === undefined) return
        const unregister = register(tabId, { disabled: playDisabled, play: () => { action(play) } })
        onCleanup(unregister)
      },
      { immediate: true },
    )

    const reconnect = async (): Promise<void> => {
      if (settling.value) return
      const id = openDocumentId()
      settling.value = true
      operationBusy.value = true
      try {
        await inputQueue.value.send(() => props.connection.recover(id, 'user')).catch(() => {})
      } finally {
        settling.value = false
        operationBusy.value = false
      }
    }

    const onKey = (event: KeyboardEvent): void => {
      if (presenting.value && (event.key === 'Tab' || event.key === 'Escape')) return
      event.stopPropagation()
      if (!interaction.isInputTarget(event.target) && event.target !== canvas.value && event.target !== viewport.value) return
      if (playbackTransition.value !== undefined) {
        event.preventDefault()
        if (event.key === 'Escape') action(stop)
        return
      }
      if (settling.value || renderStop.value !== undefined) {
        event.preventDefault()
        return
      }
      if (playing.value) {
        event.preventDefault()
        if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key)) action(() => send.value.presentation({ action: 'previous' }))
        else if ([' ', 'ArrowRight', 'ArrowDown', 'Enter', 'PageDown'].includes(event.key)) {
          action(() => send.value.presentation({ action: 'next' }))
        }
        return
      }
      if (event.isComposing) return
      if (
        document.value?.info.documentType === 'presentation'
        && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey
        && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
      ) {
        event.preventDefault()
        stepPart(event.key === 'ArrowLeft' ? -1 : 1)
        return
      }
      interaction.key(event)
    }

    useModalLayer(editor, presenting, () => { action(stop) })

    const button = (key: OfficeAction, onClick: () => Promise<unknown>, disabled = false, active?: boolean) =>
      ToolbarButton({
        action: key,
        label: props.t(key),
        disabled: disabled || busy.value,
        active,
        onClick: () => { action(onClick) },
      })

    return () => {
      const doc = document.value
      const pagination = doc === undefined ? [] : previewPages(doc.info)
      const renderFailure = renderStop.value?.message
      const displayedFailure = renderFailure ?? failure.value
      const hasPartTabs = !playing.value && (doc?.info.documentType === 'spreadsheet' || doc?.info.documentType === 'presentation')

      return h(Fragment, null, [
        h('div', { ref: viewMount, class: css.viewMount }),
        h(Teleport, { to: viewTarget }, [
          h(
            'div',
            {
              ref: editor,
              class: `${css.editor} ${playing.value ? css.playing : ''}`,
              onKeydown: onKey,
              role: presenting.value ? 'dialog' : undefined,
              'aria-modal': presenting.value ? true : undefined,
              'aria-label': presenting.value ? props.t('playbackControls') : undefined,
            },
            [
              displayedFailure !== undefined
                ? h('div', { class: css.error, role: 'alert' }, [
                  props.t(renderStop.value?.kind === 'paused' ? 'channelPaused' : 'failure', { message: displayedFailure }),
                  doc === undefined ? button('retry', () => open()) : null,
                  doc !== undefined && renderStop.value?.kind === 'paused' ? button('reconnect', reconnect) : null,
                  renderFailure !== undefined && failure.value !== undefined
                    ? h('span', null, props.t('failure', { message: failure.value }))
                    : null,
                ])
                : null,
              (reconnecting.value || leaseOffline.value) && displayedFailure === undefined
                ? h('div', { class: css.notice, role: 'status' }, props.t('reconnecting'))
                : null,
              waitingForFrames.value && displayedFailure === undefined
                ? h('div', { class: css.notice, role: 'status' }, props.t('waitingForFrames'))
                : null,
              doc === undefined && displayedFailure === undefined
                ? h('div', { class: css.opening, role: 'status', 'data-document-loading': '' }, [
                  h(StateDot, { state: 'ongoing', size: 28 }),
                  h(
                    'span',
                    null,
                    props.t(
                      loadingStage.value === undefined
                        ? 'loading'
                        : loadingStage.value === 'fonts'
                          ? 'loadingFonts'
                          : loadingStage.value === 'engine'
                            ? 'loadingEngine'
                            : 'loadingDocument',
                    ),
                  ),
                ])
                : null,
              doc !== undefined
                ? h(
                  'div',
                  {
                    class: `${css.documentArea} ${doc.info.documentType === 'spreadsheet' && !playing.value ? css.sheet : ''}`,
                    id: hasPartTabs ? partPanelId : undefined,
                    role: hasPartTabs ? 'tabpanel' : undefined,
                    'aria-labelledby': hasPartTabs ? `${partPanelId}-sheet-${doc.info.part}` : undefined,
                    'data-office-document-area': '',
                    onPointermove: (event: PointerEvent) => {
                      const controls = playbackControls.value
                      if (controls !== null) {
                        floating.onActiveChange(
                          (event.target instanceof Node && controls.contains(event.target))
                          || controls.contains(globalThis.document.activeElement),
                        )
                      }
                      floating.onPointerMove(event)
                    },
                    onPointerleave: floating.onPointerLeave,
                  },
                  [
                    pagination.length === 0 && initialPaint.value && displayedFailure === undefined && !waitingForFrames.value
                      ? h('div', { class: css.painting, role: 'status' }, [
                        h(StateDot, { state: 'ongoing', size: 28 }),
                        h('span', null, props.t('loadingPaint')),
                      ])
                      : null,
                    doc.info.documentType === 'spreadsheet' && !playing.value
                      ? h(Fragment, null, [
                        h('button', {
                          type: 'button',
                          class: css.headerCorner,
                          'aria-label': props.t('selectSheet'),
                          onClick: () => { interaction.selectHeader() },
                        }),
                        h('div', { class: css.columnHeaders, onClick: interaction.headerClick }, [h('div', { ref: columnHeaders })]),
                        h('div', { class: css.rowHeaders, onClick: interaction.headerClick }, [h('div', { ref: rowHeaders })]),
                      ])
                      : null,
                    h(
                      'div',
                      {
                        class: `${css.viewport} ${doc.info.documentType === 'presentation' && !playing.value ? css.slideViewport : ''}`,
                        ref: viewport,
                        'data-office-viewport': '',
                        tabindex: doc.info.documentType === 'presentation' && !playing.value ? 0 : undefined,
                        onPointerdown: (event: PointerEvent) => {
                          if (doc.info.documentType === 'presentation' && !playing.value) {
                            (event.currentTarget as HTMLElement).focus({ preventScroll: true })
                          }
                        },
                      },
                      [
                        h(
                          'div',
                          {
                            class: css.document,
                            ref: documentElement,
                            style: {
                              width: playing.value ? '100%' : `${Math.max(1, (doc.info.width * zoom.value) / 15)}px`,
                              height: playing.value ? '100%' : `${Math.max(1, (doc.info.height * zoom.value) / 15)}px`,
                            },
                          },
                          [
                            h('div', { ref: previewLayer, class: css.pagePreviews, hidden: playing.value }),
                            ...(!playing.value && displayedFailure === undefined && !waitingForFrames.value
                              ? pagination
                                .filter(page => initialPaint.value && !readyPages.value.has(page.index) && (page.part === undefined || page.part === doc.info.part))
                                .map(page =>
                                  h(
                                    'div',
                                    {
                                      key: page.index,
                                      class: css.pageLoading,
                                      role: 'status',
                                      'data-office-page-loading': page.index,
                                      style: {
                                        left: `${page.x * zoom.value / 15}px`,
                                        top: `${page.y * zoom.value / 15}px`,
                                        width: `${page.width * zoom.value / 15}px`,
                                        height: `${page.height * zoom.value / 15}px`,
                                      },
                                    },
                                    [h(StateDot, { state: 'ongoing', size: 28 }), h('span', null, props.t('loadingPaint'))],
                                  ),
                                )
                              : []),
                            h(
                              'div',
                              {
                                class: css.surface,
                                hidden: !tab.visible || occluded.value,
                                style: {
                                  width: playing.value ? '100%' : `${Math.min(viewportSize.value.width, (doc.info.width * zoom.value) / 15)}px`,
                                  height: playing.value ? '100%' : `${Math.min(viewportSize.value.height, (doc.info.height * zoom.value) / 15)}px`,
                                },
                              },
                              [
                                h(DocumentSurface, {
                                  document: doc,
                                  connection: props.connection,
                                  channelEpoch: channelEpoch.value,
                                  playing: playing.value,
                                  suspended: transitioningPlayback.value || leaseOffline.value,
                                  failed: renderStop.value !== undefined,
                                  visible: visibleState(),
                                  zoom: zoom.value,
                                  viewport,
                                  documentElement,
                                  previewLayer,
                                  rows: rowHeaders,
                                  columns: columnHeaders,
                                  contentView,
                                  controls: surface,
                                  send: send.value,
                                  paint,
                                  failure: failRendering,
                                  waiting: (val: boolean) => { waitingForFrames.value = val },
                                  initial: (val: boolean) => { initialPaint.value = val },
                                  pageReady,
                                  size: measureSize,
                                  t: props.t,
                                }),
                                h('canvas', {
                                  key: playing.value ? 'presentation' : 'input',
                                  class: css.canvas,
                                  'data-waiting': (playing.value && waitingForFrames.value) || undefined,
                                  style: { cursor: interaction.cursor() },
                                  ref: canvas,
                                  tabindex: 0,
                                  'aria-label': props.t('editor'),
                                  onPointerdown: (event: PointerEvent) => {
                                    if (event.pointerType !== 'touch') (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
                                  },
                                  onPointercancel: (event: PointerEvent) => { if (event.pointerType !== 'touch') interaction.cancelPointer() },
                                  onLostpointercapture: (event: PointerEvent) => { if (event.pointerType !== 'touch') interaction.cancelPointer() },
                                  onMousedown: (event: MouseEvent) => { interaction.pointer(event, 0) },
                                  onMouseup: (event: MouseEvent) => {
                                    if (playing.value) action(() => send.value.presentation({ action: 'next' }))
                                    else interaction.pointer(event, 1)
                                  },
                                  onMousemove: (event: MouseEvent) => { interaction.pointer(event, 2) },
                                }),
                              ],
                            ),
                            !playing.value && doc.info.documentType === 'text' ? renderPageGaps(pagination) : null,
                            h('div', { 'data-office-interaction-overlay': '', style: { opacity: initialPaint.value && !playing.value ? '0' : '1' } }, [
                              interaction.overlay(),
                            ]),
                          ],
                        ),
                      ],
                    ),
                    !playing.value
                      ? h(ZoomControls, {
                        className: css.viewControls,
                        zoom: zoom.value,
                        visible: floating.visible.value,
                        labels: {
                          controls: props.t('viewControls'),
                          menu: props.t('zoom'),
                          out: props.t('zoomOut'),
                          into: props.t('zoomIn'),
                          value: percent => props.t('zoomValue', { percent }),
                        },
                        fit: doc.info.documentType === 'spreadsheet'
                          ? undefined
                          : {
                            label: props.t(doc.info.documentType === 'text' ? 'fitWidth' : 'fitPage'),
                            selected: fit.value !== undefined,
                            onSelect: () => {
                              if (!settling.value) fit.value = doc.info.documentType === 'text' ? 'width' : 'page'
                            },
                          },
                        onZoom: zoomTo,
                        onActiveChange: floating.onActiveChange,
                      })
                      : null,
                    playing.value
                      ? h(
                        'div',
                        {
                          ref: playbackControls,
                          class: css.playbackControls,
                          role: 'toolbar',
                          'aria-label': props.t('playbackControls'),
                          'data-visible': floating.visible.value,
                          onPointerenter: () => { floating.onActiveChange(true) },
                          onPointerleave: (event: PointerEvent) => {
                            if (!(event.currentTarget as HTMLElement).contains(globalThis.document.activeElement)) {
                              floating.onActiveChange(false)
                            }
                          },
                          onFocusin: () => { floating.onActiveChange(true) },
                          onFocusout: (event: FocusEvent) => {
                            const target = event.currentTarget as HTMLElement
                            if (!target.contains(event.relatedTarget as Node | null) && !target.matches(':hover')) {
                              floating.onActiveChange(false)
                            }
                          },
                        },
                        [
                          button('previous', () => send.value.presentation({ action: 'previous' })),
                          button('next', () => send.value.presentation({ action: 'next' })),
                          button(paused.value ? 'resume' : 'pause', async () => {
                            await send.value.presentation({ action: 'pause', paused: !paused.value })
                            paused.value = !paused.value
                          }),
                          button('stop', stop),
                        ],
                      )
                      : null,
                  ],
                )
                : null,
              hasPartTabs && doc !== undefined
                ? h(SheetTabs, {
                  parts: doc.info.parts,
                  selected: doc.info.part,
                  panelId: partPanelId,
                  label: props.t(doc.info.documentType === 'spreadsheet' ? 'sheet' : 'slide'),
                  listLabel: props.t(doc.info.documentType === 'spreadsheet' ? 'sheetList' : 'slideList'),
                  onSelect: selectPart,
                })
                : null,
            ],
          ),
        ]),
      ])
    }
  },
})
