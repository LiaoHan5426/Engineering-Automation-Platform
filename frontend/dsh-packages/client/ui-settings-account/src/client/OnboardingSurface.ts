/** Body-level introduction with shared background interaction ownership. */
import { defineComponent, h, onBeforeUnmount, onMounted, watch } from 'vue'
import { acquireOverlayInert } from './overlay-inert.ts'
import css from './OnboardingSurface.module.css'

/**
 * Render an onboarding stage, which its owner places in the application
 * document's body portal, and keep the application root inert while mounted.
 */
export const OnboardingSurface = defineComponent({
  name: 'OnboardingSurface',
  props: {
    exiting: { type: Boolean, default: false },
  },
  setup(props, { slots }) {
    let rootState: { element: HTMLElement; opacity: string; release: () => void } | null = null

    onMounted(() => {
      const appRoot = document.getElementById('root')
      if (appRoot === null) return
      const release = acquireOverlayInert(appRoot)
      const opacity = appRoot.style.opacity
      rootState = { element: appRoot, opacity, release }
      appRoot.style.opacity = props.exiting ? opacity : '0'
    })

    onBeforeUnmount(() => {
      if (rootState === null) return
      rootState.release()
      rootState.element.style.opacity = rootState.opacity
      rootState = null
    })

    watch(() => props.exiting, (exiting) => {
      if (rootState !== null) rootState.element.style.opacity = exiting ? rootState.opacity : '0'
    }, { flush: 'post' })

    return () => h('div', { class: css.onboardingOverlay, 'data-exiting': props.exiting || undefined, role: 'presentation' }, [
      h('div', { class: css.dragBand, 'data-window-drag': '', 'aria-hidden': 'true' }),
      h('div', { class: css.onboardingStage, 'data-window-drag-controls': '' }, slots.default?.()),
    ])
  },
})
