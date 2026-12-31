/**
 * Pointer ownership shared by the docking surface and the float layer.
 */
import { onUnmounted, ref } from 'vue'
import css from './dockkit.module.css'

/** Handlers for one pointer gesture. */
export interface PointerFollowers {
  readonly move: (event: PointerEvent) => void
  readonly up: (event: PointerEvent) => void
  readonly cancel: () => void
}

/**
 * Take ownership of the pointer for the rest of the gesture.
 * @param element - the element the gesture started on.
 * @param pointerId - the pointer to capture.
 */
export function capturePointer(element: HTMLElement, pointerId: number): void {
  if (typeof element.setPointerCapture !== 'function') return
  element.setPointerCapture(pointerId)
}

/**
 * Shield embedded pages until release, cancellation or window blur.
 * @param element - the element the gesture started on.
 * @param pointerId - the pointer to capture and follow.
 * @param followers - listeners for move, release, and cancel.
 * @returns detach callback removing the shield and listeners.
 */
export function followPointer(element: HTMLElement, pointerId: number, followers: PointerFollowers): () => void {
  capturePointer(element, pointerId)
  const controller = new AbortController()
  const { signal } = controller
  // Chromium can release capture early and deliver pointerup to a child document.
  const shield = document.createElement('div')
  shield.className = css.gestureShield!
  document.body.append(shield)
  signal.addEventListener('abort', () => { shield.remove() }, { once: true })
  const own = (event: PointerEvent): boolean => event.pointerId === pointerId
  window.addEventListener('pointermove', (event) => { if (own(event)) followers.move(event) }, { signal })
  window.addEventListener('pointerup', (event) => {
    if (!own(event)) return
    controller.abort()
    followers.up(event)
  }, { signal })
  const cancel = (): void => {
    controller.abort()
    followers.cancel()
  }
  window.addEventListener('pointercancel', (event) => { if (own(event)) cancel() }, { signal })
  window.addEventListener('blur', cancel, { signal })
  return () => { controller.abort() }
}

/** What one gesture does while it lasts and when it settles. */
export interface GestureFollowers {
  readonly move: (event: PointerEvent) => void
  /** The release. The gesture has already ended, and its preview reset, when this runs. */
  readonly up: (event: PointerEvent) => void
}

/**
 * Start a gesture from the element a press landed on.
 * @param element - the pressed element; the pointer is captured on it.
 * @param pointerId - the pressing pointer.
 * @param followers - what the gesture does.
 */
export type BeginGesture = (element: HTMLElement, pointerId: number, followers: GestureFollowers) => void

/**
 * One pointer gesture at a time for a component.
 * @param reset - clears the component's gesture preview.
 * @returns the gesture starter, called from a pointer-down handler.
 */
export function useGesture(reset: () => void): BeginGesture {
  const inFlight = ref<{ readonly stop: () => void; readonly end: () => void } | undefined>(undefined)
  onUnmounted(() => { inFlight.value?.stop() })
  return (element, pointerId, followers) => {
    inFlight.value?.end()
    const settle = (): void => {
      inFlight.value = undefined
      reset()
    }
    const stop = followPointer(element, pointerId, {
      move: followers.move,
      up: (event) => {
        settle()
        followers.up(event)
      },
      cancel: settle,
    })
    inFlight.value = {
      stop,
      end: () => {
        stop()
        settle()
      },
    }
  }
}
