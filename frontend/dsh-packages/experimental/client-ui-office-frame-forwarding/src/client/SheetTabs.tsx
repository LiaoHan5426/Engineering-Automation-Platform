/** Scrollable Office part navigation; the native document remains the selection owner. */
import { defineComponent, h, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PropType } from 'vue'
import { Button, IconFlatListOutlineRegular, Menu, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './SheetTabs.module.css'

interface Part {
  index: number
  name: string
}

function reveal(button: HTMLElement, scroller: HTMLElement): void {
  const bounds = button.getBoundingClientRect()
  const viewport = scroller.getBoundingClientRect()
  if (bounds.left < viewport.left) scroller.scrollLeft += bounds.left - viewport.left
  else if (bounds.right > viewport.right) scroller.scrollLeft += bounds.right - viewport.right
}

function renderPartTab({ part, position, selected, panelId, onSelect, onKeyDown }: {
  readonly part: Part
  readonly position: number
  readonly selected: number
  readonly panelId: string
  readonly onSelect: (part: number) => void
  readonly onKeyDown: (event: KeyboardEvent, position: number) => void
}) {
  return h(
    Tooltip,
    { key: part.index, label: part.name, side: 'top', portal: true, delayMs: 400 },
    {
      default: () =>
        h('span', { class: css.tabAnchor }, [
          h(
            Button,
            {
              id: `${panelId}-sheet-${part.index}`,
              role: 'tab',
              'aria-selected': part.index === selected,
              'aria-controls': panelId,
              tabindex: part.index === selected ? 0 : -1,
              className: css.tab,
              size: 'sm',
              variant: 'ghost',
              onClick: () => { onSelect(part.index) },
              onKeydown: (event: KeyboardEvent) => { onKeyDown(event, position) },
            },
            { default: () => h('span', { class: css.name }, part.name) },
          ),
        ]),
    },
  )
}

/**
 * Render name-only sheet or slide tabs and an overflow menu.
 */
export const SheetTabs = defineComponent({
  name: 'SheetTabs',
  props: {
    parts: { type: Array as PropType<readonly Part[]>, required: true },
    selected: { type: Number, required: true },
    onSelect: { type: Function as PropType<(part: number) => void>, required: true },
    label: { type: String, required: true },
    listLabel: { type: String, required: true },
    panelId: { type: String, required: true },
  },
  setup(props) {
    const root = ref<HTMLDivElement | null>(null)
    const scroller = ref<HTMLDivElement | null>(null)
    const tabs = ref<HTMLDivElement | null>(null)
    const overflow = ref(false)
    const menuOpen = ref(false)
    let observer: ResizeObserver | undefined

    const closeMenu = (): void => { menuOpen.value = false }
    const selectFromMenu = (id: string): void => {
      menuOpen.value = false
      props.onSelect(Number(id))
    }
    const toggleMenu = (): void => { menuOpen.value = !menuOpen.value }

    const update = (): void => {
      const container = root.value
      const list = tabs.value
      const scroll = scroller.value
      if (container === null || list === null || scroll === null) return
      const overflowing = list.scrollWidth > container.clientWidth
      overflow.value = overflowing
      const active = list.querySelector<HTMLButtonElement>('[aria-selected="true"]')
      if (!overflowing) {
        if (menuOpen.value || container.querySelector('[aria-haspopup="menu"]') === document.activeElement) {
          active?.focus({ preventScroll: true })
        }
        menuOpen.value = false
      }
      if (active !== null) reveal(active, scroll)
    }

    onMounted(() => {
      update()
      observer = new ResizeObserver(update)
      if (root.value !== null) observer.observe(root.value)
      if (tabs.value !== null) observer.observe(tabs.value)
      if (scroller.value !== null) observer.observe(scroller.value)
    })
    onBeforeUnmount(() => { observer?.disconnect() })
    watch(
      () => [props.parts, menuOpen.value, props.selected] as const,
      () => { void nextTick(update) },
      { flush: 'post' },
    )

    const onKeyDown = (event: KeyboardEvent, position: number): void => {
      let next: number
      switch (event.key) {
        case 'ArrowLeft': next = (position + props.parts.length - 1) % props.parts.length; break
        case 'ArrowRight': next = (position + 1) % props.parts.length; break
        case 'Home': next = 0; break
        case 'End': next = props.parts.length - 1; break
        default: return
      }
      event.preventDefault()
      event.stopPropagation()
      const list = tabs.value as HTMLDivElement
      const scroll = scroller.value as HTMLDivElement
      const part = props.parts[next] as Part
      const button = list.querySelectorAll<HTMLButtonElement>('[role="tab"]').item(next)
      button.focus({ preventScroll: true })
      reveal(button, scroll)
      props.onSelect(part.index)
    }

    return () =>
      h('div', { class: css.navigation, ref: root }, [
        h('div', { class: css.scroller, ref: scroller }, [
          h(
            'div',
            { class: css.tabs, role: 'tablist', 'aria-label': props.label, ref: tabs },
            props.parts.map((part, position) =>
              renderPartTab({
                part,
                position,
                selected: props.selected,
                panelId: props.panelId,
                onSelect: props.onSelect,
                onKeyDown,
              }),
            ),
          ),
        ]),
        overflow.value
          ? h(Menu, {
            open: menuOpen.value,
            onClose: closeMenu,
            onSelect: selectFromMenu,
            selectedId: String(props.selected),
            items: props.parts.map(part => ({ id: String(part.index), label: part.name })),
            portal: true,
            side: 'top',
            align: 'end',
            autoFocus: true,
            className: css.menu,
            anchor: h(
              Tooltip,
              { label: props.listLabel, side: 'top', portal: true, disabled: menuOpen.value },
              {
                default: () =>
                  h('span', { class: css.tabAnchor }, [
                    h(Button, {
                      className: css.listButton,
                      size: 'sm',
                      variant: 'ghost',
                      icon: h(IconFlatListOutlineRegular, { size: 16 }),
                      'aria-label': props.listLabel,
                      'aria-haspopup': 'menu',
                      'aria-expanded': menuOpen.value,
                      onClick: toggleMenu,
                    }),
                  ]),
              },
            ),
          })
          : null,
      ])
  },
})
