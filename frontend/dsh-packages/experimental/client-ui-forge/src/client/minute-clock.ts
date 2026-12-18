/** The time that relative times such as "5 minutes ago" are counted from, read again as they change. */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { Ref } from 'vue'

const MINUTE_MS = 60_000

/**
 * Read the current time when the component mounts and once a minute while it stays mounted.
 */
export function useMinuteClock(): Ref<number> {
  const now = ref(Date.now())
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    timer = setInterval(() => { now.value = Date.now() }, MINUTE_MS)
  })
  onBeforeUnmount(() => {
    if (timer !== undefined) clearInterval(timer)
  })
  return now
}
