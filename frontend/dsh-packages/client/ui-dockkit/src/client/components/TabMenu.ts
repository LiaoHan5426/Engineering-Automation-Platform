/**
 * The per-tab context menu, opened by a secondary press on the chip.
 */
import { Teleport, defineComponent, h, nextTick, ref, watch, type CSSProperties, type DefineComponent, type PropType, type VNodeChild } from 'vue'
import { MenuSurface, focusWithoutRing, modalSelector, observeComposition } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { DockLabels } from '../contract/adapter.ts'
import css from './dockkit.module.css'

/** Gap between the opening control and the menu, and the viewport margin kept clear. */
const MENU_GAP = 4

/** What the menu offers, where it anchors, and how it closes. */
export interface TabMenuProps {
  readonly labels: DockLabels
  /** The control that opened the menu; the menu hangs below its left edge. */
  readonly anchor: HTMLElement
  /** Close the tab; `undefined` removes the kit's item, leaving the extras only. */
  readonly onClose: (() => void) | undefined
  /** Dismiss without acting. */
  readonly onDismiss: () => void
  /** Embedder items, rendered after the kit's own; absent means none. */
  readonly extras: VNodeChild
}

/** Where the menu sits, or `undefined` before the first measurement. */
function placeMenu(anchor: HTMLElement, menu: HTMLElement): CSSProperties {
  const rect = anchor.getBoundingClientRect()
  const width = menu.offsetWidth
  const left = rect.left + width + MENU_GAP > window.innerWidth
    ? Math.max(MENU_GAP, rect.right - width)
    : rect.left
  return { top: `${rect.bottom + MENU_GAP}px`, left: `${left}px` }
}

function hasAnyItems(onClose: (() => void) | undefined, extras: VNodeChild): boolean {
  if (onClose !== undefined) return true
  if (extras == null || extras === false || extras === '') return false
  if (Array.isArray(extras)) return extras.some(item => item != null && item !== false && item !== '')
  return true
}

/** The actions menu body, anchored to the control that opened it. */
export const TabMenu: DefineComponent<TabMenuProps> = defineComponent({
  name: 'TabMenu',
  props: {
    labels: { type: Object as PropType<DockLabels>, required: true },
    anchor: { type: Object as PropType<HTMLElement>, required: true },
    onClose: { type: Function as PropType<(() => void) | undefined>, default: undefined },
    onDismiss: { type: Function as PropType<() => void>, required: true },
    extras: { type: null as unknown as PropType<VNodeChild>, default: undefined },
  },
  setup(props) {
    const self = ref<HTMLDivElement | null>(null)
    const position = ref<CSSProperties | undefined>(undefined)

    const stop = (event: Event): void => { event.stopPropagation() }

    watch(
      () => [props.anchor, props.onClose, props.extras] as const,
      async () => {
        if (!hasAnyItems(props.onClose, props.extras)) return
        await nextTick()
        if (self.value !== null) position.value = placeMenu(props.anchor, self.value)
      },
      { immediate: true },
    )

    watch(
      () => [self.value, props.anchor] as const,
      ([menu, anchor], _prev, onCleanup) => {
        if (menu === null) return
        const doc = menu.ownerDocument
        const composition = observeComposition(doc)
        const onKeyDown = (event: KeyboardEvent): void => {
          if (composition.guards(event) || event.defaultPrevented || event.key !== 'Escape'
            || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
          const top = [...doc.querySelectorAll(modalSelector)].at(-1)
          if (top !== menu) return
          event.preventDefault()
          if (event.repeat) return
          const restoreFocus = menu.contains(doc.activeElement)
          props.onDismiss()
          if (restoreFocus) focusWithoutRing(anchor)
        }
        doc.addEventListener('keydown', onKeyDown, true)
        const onPointerDown = (event: PointerEvent): void => {
          if (event.target instanceof Node && menu.contains(event.target)) return
          props.onDismiss()
        }
        window.addEventListener('pointerdown', onPointerDown, true)
        onCleanup(() => {
          composition.dispose()
          doc.removeEventListener('keydown', onKeyDown, true)
          window.removeEventListener('pointerdown', onPointerDown, true)
        })
      },
      { immediate: true },
    )

    return () => {
      if (!hasAnyItems(props.onClose, props.extras)) return null
      return h(Teleport, { to: document.body }, [
        h(MenuSurface, {
          className: css.menu,
          elementRef: (el: HTMLElement | null) => { self.value = el as HTMLDivElement | null },
          role: 'menu',
          'data-dockkit-tab-menu': '',
          style: position.value ?? { visibility: 'hidden', top: '0px', left: '0px' },
          onPointerdown: stop,
          onClick: stop,
          onAuxclick: stop,
        } as Record<string, unknown>, () => [
          props.onClose !== undefined
            ? h('button', {
              type: 'button',
              role: 'menuitem',
              class: css.menuItem,
              'data-dockkit-menu-close': '',
              onClick: props.onClose,
            }, props.labels.closeTab)
            : null,
          props.extras,
        ]),
      ])
    }
  },
}) as unknown as DefineComponent<TabMenuProps>
