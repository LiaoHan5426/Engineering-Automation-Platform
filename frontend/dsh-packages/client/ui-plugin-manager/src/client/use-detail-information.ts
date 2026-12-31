/** Switch detail metadata between the side rail and an information tab without remounting its controls. */
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue'

export interface DetailInformationState {
  readonly navigationRef: Ref<HTMLDivElement | null>
  readonly compact: Ref<boolean>
  readonly value: Ref<'overview' | 'settings' | 'information'>
  readonly select: (value: string) => void
}

export function useDetailInformation(
  section: () => 'overview' | 'settings',
  onSection: (section: 'overview' | 'settings') => void,
): DetailInformationState {
  const navigationRef = shallowRef<HTMLDivElement | null>(null)
  const compact = ref(false)
  const information = ref(false)
  let observer: ResizeObserver | undefined

  const measure = () => {
    const element = navigationRef.value
    if (!element) return
    const width = element.getBoundingClientRect().width
    const next = width > 0 && width <= 740
    if (!next) {
      const infoTab = element.querySelector<HTMLButtonElement>('[id$="-information"]')
      if (infoTab && document.activeElement === infoTab) {
        element.querySelector<HTMLButtonElement>(`[id$="-${section()}"]`)?.focus()
      }
      information.value = false
    }
    compact.value = next
  }

  onMounted(() => {
    measure()
    if (typeof ResizeObserver !== 'undefined' && navigationRef.value) {
      observer = new ResizeObserver(measure)
      observer.observe(navigationRef.value)
    }
  })

  watch(navigationRef, (el) => {
    observer?.disconnect()
    observer = undefined
    if (el && typeof ResizeObserver !== 'undefined') {
      measure()
      observer = new ResizeObserver(measure)
      observer.observe(el)
    }
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
  })

  const select = (value: string): void => {
    information.value = value === 'information'
    if (value !== 'information') onSection(value === 'settings' ? 'settings' : 'overview')
  }

  const value = computed<'overview' | 'settings' | 'information'>(() =>
    compact.value && information.value ? 'information' : section(),
  )

  return { navigationRef, compact, value, select }
}
