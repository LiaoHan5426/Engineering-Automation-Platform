/** Pointer, focus, and menu visibility shared by document preview toolbars. */
import { onBeforeUnmount, ref } from 'vue'
import type { Ref } from 'vue'

/** Visibility state and handlers for a toolbar's containing document region. */
export interface FloatingToolbarState {
  readonly visible: Ref<boolean>
  readonly show: () => void
  readonly scheduleHide: () => void
  readonly clearHide: () => void
  readonly onActiveChange: (active: boolean) => void
  readonly onPointerMove: (event: PointerEvent) => void
  readonly onPointerLeave: () => void
}

/**
 * Reveal a toolbar near the bottom of its document region and retain active controls.
 */
export function useFloatingToolbar(): FloatingToolbarState {
  const visible = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  let inRevealZone = false
  let active = false

  const clearHide = (): void => {
    clearTimeout(timer)
    timer = undefined
  }
  const show = (): void => {
    clearHide()
    visible.value = true
  }
  const scheduleHide = (): void => {
    clearHide()
    if (inRevealZone || active) return
    timer = setTimeout(() => {
      timer = undefined
      visible.value = false
    }, 420)
  }
  const onActiveChange = (value: boolean): void => {
    active = value
    if (value) show()
    else scheduleHide()
  }
  const onPointerMove = (event: PointerEvent): void => {
    const target = event.currentTarget as HTMLElement | null
    inRevealZone = event.pointerType === 'mouse'
      && target !== null
      && event.clientY >= target.getBoundingClientRect().bottom - 72
    if (inRevealZone) show()
    else scheduleHide()
  }
  const onPointerLeave = (): void => {
    inRevealZone = false
    scheduleHide()
  }
  onBeforeUnmount(clearHide)
  return { visible, show, scheduleHide, clearHide, onActiveChange, onPointerMove, onPointerLeave }
}
