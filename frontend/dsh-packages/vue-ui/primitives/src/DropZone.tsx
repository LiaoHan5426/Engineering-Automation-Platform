import { defineComponent, h, shallowRef, watch, type PropType, type VNodeChild } from 'vue'
import css from './DropZone.module.css'

/** Viewport rectangle, in px. */
export interface DropZoneRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** Props of {@link DropZone}. */
export interface DropZoneProps {
  /** Rectangle the zone covers. */
  readonly rect: DropZoneRect
  /** Glyph shown above the label. */
  readonly icon?: VNodeChild
  /** Localized name of what a drop does. */
  readonly label: string
  /** Show the card only while the pointer is over the zone, for a zone that would otherwise hide what it covers. */
  readonly quiet?: boolean | undefined
  /** Stack above the other zones of the drag, for a zone inside the rectangle of another. */
  readonly raised?: boolean | undefined
  /** Called when the drag is released over the zone. */
  readonly onDrop: () => void
}

/**
 * Drop target over one viewport rectangle for a drag that starts inside the application.
 */
export const DropZone = defineComponent({
  name: 'DropZone',
  inheritAttrs: false,
  props: {
    rect: { type: Object as PropType<DropZoneRect>, required: true },
    icon: null as unknown as PropType<VNodeChild>,
    label: { type: String, required: true },
    quiet: Boolean,
    raised: Boolean,
    onDrop: { type: Function as PropType<() => void>, required: true },
  },
  setup(props, { slots }) {
    const zone = shallowRef<HTMLDivElement | null>(null)
    const over = shallowRef(false)
    const elsewhere = shallowRef(false)

    watch(
      zone,
      (el, _prev, onCleanup) => {
        if (el === null) return
        const track = (event: globalThis.DragEvent): void => {
          const under = (event.target as Partial<Element> | null)?.closest?.('[data-drop-zone]')
          elsewhere.value = under != null && under !== el
        }
        const doc = el.ownerDocument
        doc.addEventListener('dragenter', track, true)
        doc.addEventListener('dragover', track, true)
        onCleanup(() => {
          doc.removeEventListener('dragenter', track, true)
          doc.removeEventListener('dragover', track, true)
        })
      },
      { flush: 'post', immediate: true },
    )

    const accept = (event: DragEvent): void => {
      event.preventDefault()
      event.stopPropagation()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
      over.value = true
    }

    return () =>
      h(
        'div',
        {
          ref: zone,
          class: css.zone,
          style: {
            left: `${props.rect.left}px`,
            top: `${props.rect.top}px`,
            width: `${props.rect.width}px`,
            height: `${props.rect.height}px`,
          },
          'data-drop-zone': '',
          'data-active': over.value || undefined,
          'data-quiet': props.quiet || elsewhere.value || undefined,
          'data-raised': props.raised || undefined,
          onDragenter: accept,
          onDragover: accept,
          onDragleave: (event: DragEvent) => {
            const current = event.currentTarget as HTMLElement | null
            if (current && !current.contains(event.relatedTarget as Node | null)) over.value = false
          },
          onDrop: (event: DragEvent) => {
            event.preventDefault()
            event.stopPropagation()
            over.value = false
            props.onDrop()
          },
        },
        [
          h('div', { class: css.card }, [
            slots.icon ? slots.icon() : props.icon,
            h('span', { class: css.label }, props.label),
          ]),
        ],
      )
  },
})
