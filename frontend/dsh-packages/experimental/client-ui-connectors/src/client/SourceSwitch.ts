import { defineComponent, h, onMounted, onScopeDispose, ref, watch } from 'vue'
import type { ImportSourceKind } from '../types.ts'
import css from './ImportServers.module.css'

interface Props {
  id: string
  label: string
  value: ImportSourceKind
  disabled: boolean
  options: readonly { value: ImportSourceKind; label: string }[]
  onChange: (kind: ImportSourceKind) => void
}

/** Keep keyboard focus visible independently of the file currently shown. */
export const SourceSwitch = defineComponent((props: Props) => {
  const track = ref<HTMLDivElement>()
  const thumb = ref<{ left: number; width: number; slides: boolean }>()
  const start = ref(false)
  const end = ref(false)
  function fade() {
    const root = track.value
    if (!root) return
    start.value = root.scrollLeft > 1
    end.value = root.scrollWidth - root.clientWidth - root.scrollLeft > 1
  }
  function center(button: HTMLElement, behavior: ScrollBehavior) {
    const root = track.value
    if (!root || root.scrollWidth <= root.clientWidth) return
    root.scrollTo({ left: button.offsetLeft + (button.offsetWidth - root.clientWidth) / 2, behavior })
  }
  function measure(slides: boolean) {
    const root = track.value
    const selected = root?.querySelector<HTMLElement>('button[aria-pressed="true"]')
    if (!root || !selected) return
    thumb.value = { left: selected.offsetLeft, width: selected.offsetWidth, slides }
    const focused = root.querySelector<HTMLElement>('button:focus-visible')
    center(slides ? selected : focused ?? selected, slides ? 'auto' : 'instant')
    fade()
  }
  let observer: ResizeObserver | undefined
  function observe() {
    observer?.disconnect()
    const root = track.value
    if (!root) return
    observer?.observe(root)
    root.querySelectorAll('button').forEach(button => observer?.observe(button))
    measure(false)
  }
  onMounted(() => {
    if (typeof ResizeObserver !== 'undefined') observer = new ResizeObserver(() => measure(false))
    observe()
  })
  onScopeDispose(() => observer?.disconnect())
  watch(() => props.options.map(option => option.value).join(','), observe, { flush: 'post' })
  watch(() => props.value, () => measure(true), { flush: 'post' })
  return () => h('div', { class: css.sources, role: 'group', 'aria-label': props.label }, [
    h('div', { ref: track, class: [css.track, start.value && css.cutStart, end.value && css.cutEnd], onScroll: fade }, [
      h('span', { class: [css.thumb, thumb.value?.slides && css.slides], 'aria-hidden': 'true',
        style: thumb.value && { '--dsh-thumb-left': `${thumb.value.left}px`, '--dsh-thumb-width': `${thumb.value.width}px` } }),
      ...props.options.map(({ value, label }) => h('button', {
        type: 'button', key: value, id: `${props.id}-${value}`, class: css.source,
        'aria-pressed': props.value === value, 'aria-controls': `${props.id}-${value}-panel`, disabled: props.disabled,
        onFocus(event: FocusEvent) {
          const button = event.currentTarget as HTMLElement
          if (button.matches(':focus-visible')) center(button, 'instant')
        },
        onClick: () => props.onChange(value),
      }, label)),
    ]),
  ])
}, { name: 'SourceSwitch', inheritAttrs: false, props: ['id', 'label', 'value', 'disabled', 'options', 'onChange'] })
