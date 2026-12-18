import { watch, type Ref } from 'vue'
import { OngoingLoaderClock } from './ongoingLoaderClock.ts'

/**
 * Keep one ongoing loader's CSS animations aligned for the lifetime of its root.
 * @param root - ref to the ongoing loader element; attached before post-flush effects run.
 */
export function useOngoingLoaderClock(root: Ref<HTMLElement | null>): void {
  watch(
    root,
    (element, _prev, onCleanup) => {
      if (element === null) return
      const clock = new OngoingLoaderClock(element)
      clock.start()
      onCleanup(() => {
        clock.stop()
      })
    },
    { flush: 'post', immediate: true },
  )
}
