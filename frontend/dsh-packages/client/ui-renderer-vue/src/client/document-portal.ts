/** Document-level listeners and a portal that retains its source's package style scope. */
import {
  Teleport,
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  onUpdated,
  ref,
  watch,
  type DefineComponent,
  type PropType,
  type VNodeChild,
} from 'vue'

/** Each keyboard handler receives the native event even when focus is outside the portal. */
export interface DocumentPortalProps {
  readonly children?: VNodeChild
  readonly onKeyDown?: (event: KeyboardEvent) => void
  readonly onKeyDownCapture?: (event: KeyboardEvent) => void
}

function useKeyDown(
  doc: Document,
  getHandler: () => DocumentPortalProps['onKeyDown'] | undefined,
  capture: boolean,
): void {
  watch(
    getHandler,
    (handler, _prev, onCleanup) => {
      if (!handler) return
      const listen = (event: KeyboardEvent): void => { handler(event) }
      doc.addEventListener('keydown', listen, capture)
      onCleanup(() => { doc.removeEventListener('keydown', listen, capture) })
    },
    { flush: 'sync', immediate: true },
  )
}

/**
 * Bind one stable component to the application's mount document, independently of the caller's JavaScript realm.
 * @param doc - Document of this application mount.
 * @returns Component that places its children in the document body without imposing a layout box.
 */
export function createDocumentPortal(doc: Document): DefineComponent<DocumentPortalProps> {
  return defineComponent({
    name: 'DocumentPortal',
    props: {
      children: { type: null as unknown as PropType<VNodeChild>, required: false },
      onKeyDown: { type: Function as PropType<(event: KeyboardEvent) => void>, required: false },
      onKeyDownCapture: { type: Function as PropType<(event: KeyboardEvent) => void>, required: false },
    },
    setup(props, { slots }) {
      const anchorRef = ref<HTMLElement | null>(null)
      const layer = doc.createElement('div')
      layer.setAttribute('data-document-portal', '')
      layer.style.display = 'contents'

      const syncPluginOwner = (): void => {
        const source = anchorRef.value
        if (source === null) return
        const owner = source.closest('[data-plugin]')?.getAttribute('data-plugin') ?? null
        if (owner === null) layer.removeAttribute('data-plugin')
        else layer.setAttribute('data-plugin', owner)
        if (!layer.isConnected) doc.body.append(layer)
      }

      if (!layer.isConnected) doc.body.append(layer)

      useKeyDown(doc, () => props.onKeyDownCapture, true)
      useKeyDown(doc, () => props.onKeyDown, false)

      onMounted(syncPluginOwner)
      onUpdated(syncPluginOwner)
      onBeforeUnmount(() => {
        layer.remove()
      })

      return () => [
        h('template', { ref: anchorRef }),
        h(Teleport as never, { to: layer }, slots.default ? slots.default() : (props.children ?? undefined)),
      ]
    },
  }) as unknown as DefineComponent<DocumentPortalProps>
}
