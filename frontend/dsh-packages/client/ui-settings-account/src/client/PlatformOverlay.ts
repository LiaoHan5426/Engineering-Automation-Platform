/** Desktop Platform viewport; the native child owns remote content and credentials. */
import { defineComponent, h, onBeforeUnmount, onMounted, shallowRef, Teleport, watch, type Component, type PropType } from 'vue'
import { Button, IconChevronLeftOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PlatformPage } from './platform-pages.ts'
import css from './PlatformOverlay.module.css'
import { acquireOverlayInert } from './overlay-inert.ts'

/** Non-secret commands supplied by the desktop application preload. */
export interface PlatformBridge {
  /** @param page - supported Platform destination. @param bounds - viewport rectangle. @returns after document load. */
  open(this: void, page: PlatformPage, bounds: { x: number; y: number; width: number; height: number }): Promise<void>
  /** @param bounds - viewport rectangle. @returns after native bounds update. */
  setBounds(this: void, bounds: { x: number; y: number; width: number; height: number }): Promise<void>
  /** @returns after the native document is destroyed. */
  close(this: void): Promise<void>
}

const PlatformLayer = defineComponent({
  name: 'PlatformLayer',
  props: {
    bridge: { type: Object as PropType<PlatformBridge>, required: true },
    page: { type: String as PropType<PlatformPage>, required: true },
    backLabel: { type: String, required: true },
    loadingLabel: { type: String, required: true },
    failureLabel: { type: String, required: true },
    retryLabel: { type: String, required: true },
    onClose: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    const layer = shallowRef<HTMLDivElement | null>(null)
    const back = shallowRef<HTMLButtonElement | null>(null)
    const viewport = shallowRef<HTMLDivElement | null>(null)
    const attempt = shallowRef(0)
    const status = shallowRef<'loading' | 'loaded' | 'failed'>('loading')

    let releaseBackground: (() => void)[] = []
    let previousFocus: HTMLElement | null = null

    onMounted(() => {
      previousFocus = document.activeElement as HTMLElement | null
      releaseBackground = Array.from(document.body.children as HTMLCollectionOf<HTMLElement>)
        .filter(element => !element.contains(layer.value))
        .map(element => acquireOverlayInert(element))
      back.value?.focus()
    })

    onBeforeUnmount(() => {
      for (const release of releaseBackground) release()
      releaseBackground = []
      if (previousFocus?.isConnected) previousFocus.focus()
    })

    watch(() => [props.page, attempt.value] as const, () => {
      back.value?.focus()
    }, { flush: 'post' })

    watch(() => [props.bridge, props.page, attempt.value, viewport.value] as const, ([bridge, page, _attempt, element], _prev, onCleanup) => {
      if (!element) return
      let closed = false
      const bounds = () => {
        const rect = element.getBoundingClientRect()
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
      }
      const fail = () => { if (!closed) status.value = 'failed' }
      status.value = 'loading'
      void bridge.open(page, bounds()).then(() => { if (!closed) status.value = 'loaded' }, fail)
      const observer = new ResizeObserver(() => { void bridge.setBounds(bounds()).catch(fail) })
      observer.observe(element)
      onCleanup(() => {
        closed = true
        observer.disconnect()
        void bridge.close().catch(() => {
          // Window teardown may remove the desktop IPC receiver before unmount.
        })
      })
    }, { flush: 'post' })

    const retry = (): void => { attempt.value += 1 }

    return () => h('div', {
      ref: layer,
      class: css.overlay,
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': props.backLabel,
      'data-shortcut-modal': 'platform',
    }, [
      h('header', { class: css.header, 'data-window-drag': '' }, [
        h('div', { class: css.controls }, [
          h('span', { class: css.trafficLights, 'aria-hidden': 'true' }),
          h('button', { ref: back, class: css.back, onClick: props.onClose }, [
            h(IconChevronLeftOutlineRegular, { size: 16 }),
            props.backLabel,
          ]),
        ]),
      ]),
      h('div', { ref: viewport, class: css.viewport }, [
        status.value !== 'loaded' && h('div', {
          class: css.status,
          role: 'status',
          'aria-label': status.value === 'loading' ? props.loadingLabel : undefined,
        }, [
          status.value === 'failed'
            ? [
              h('span', { class: css.failure }, [props.failureLabel]),
              h(Button, { variant: 'outline', className: css.retry ?? '', onClick: retry }, { default: () => [props.retryLabel] }),
            ]
            : h('span', { class: css.spinner, 'aria-hidden': 'true' }),
        ]),
      ]),
    ])
  },
})

/**
 * @param props - native commands, localized copy, return action, and the owner's application document portal.
 * @returns full-window Platform container in the application document's body.
 */
export const PlatformOverlay = defineComponent({
  name: 'PlatformOverlay',
  props: {
    Portal: { type: [Function, Object] as PropType<Component | undefined>, default: undefined },
    bridge: { type: Object as PropType<PlatformBridge>, required: true },
    page: { type: String as PropType<PlatformPage>, required: true },
    backLabel: { type: String, required: true },
    loadingLabel: { type: String, required: true },
    failureLabel: { type: String, required: true },
    retryLabel: { type: String, required: true },
    onClose: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    return () => {
      const content = h(PlatformLayer, {
        bridge: props.bridge,
        page: props.page,
        backLabel: props.backLabel,
        loadingLabel: props.loadingLabel,
        failureLabel: props.failureLabel,
        retryLabel: props.retryLabel,
        onClose: props.onClose,
      })
      if (props.Portal !== undefined) {
        return h(props.Portal, null, { default: () => [content] })
      }
      return h(Teleport, { to: document.body }, [content])
    }
  },
})
