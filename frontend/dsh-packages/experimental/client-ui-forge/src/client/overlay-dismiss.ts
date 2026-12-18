/** How a panel that opens over a view closes: on a press outside what it owns, or on Escape. */
import { watch } from 'vue'
import type { Ref } from 'vue'

export interface OverlayDismiss {
  readonly onPointerDownCapture: () => void
  readonly onKeyDown: (event: KeyboardEvent) => void
}

/**
 * Close an overlay panel on a press outside it, or on Escape.
 */
export function useOverlayDismiss(
  open: () => boolean,
  close: () => void,
  panel: Ref<HTMLElement | null>,
  opener: Ref<HTMLElement | null>,
): OverlayDismiss {
  let pressedInside = false

  watch(
    open,
    (isOpen, _prev, onCleanup) => {
      if (!isOpen) return
      pressedInside = false
      panel.value?.focus({ preventScroll: true })
      const onPointerDown = (): void => {
        if (pressedInside) pressedInside = false
        else close()
      }
      document.addEventListener('pointerdown', onPointerDown)
      onCleanup(() => { document.removeEventListener('pointerdown', onPointerDown) })
    },
    { flush: 'post', immediate: true },
  )

  const onPointerDownCapture = (): void => { pressedInside = true }
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !open()) return
    if (event.target instanceof Element && event.target.closest('[role="menu"], [data-menu-popup]') !== null) return
    event.stopPropagation()
    close()
    opener.value?.focus()
  }
  return { onPointerDownCapture, onKeyDown }
}
