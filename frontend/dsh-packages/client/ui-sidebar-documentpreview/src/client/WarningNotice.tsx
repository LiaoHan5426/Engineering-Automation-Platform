/** Shared non-modal preview warning with keyboard focus restoration. */
import { computed, defineComponent, Fragment, h, ref, shallowRef, Teleport, useId, watch } from 'vue'

import clsx from 'clsx'
import { Button, IconCloseOutlineRegular, IconWarningTriangleOutlineRegular, Tooltip, useDismissOnOutsidePointer } from '@deepseek-ai/dsh-client-ui-primitives/client'
import common from './TextPreview.module.css'
import css from './WarningNotice.module.css'
export interface WarningNoticeProps {
  readonly items: readonly string[]
  readonly marker: 'office-font' | 'pdf-page'
  readonly triggerLabel: string
  readonly title: string
  readonly description: string
  readonly countLabel: string
  readonly closeLabel: string
}
export const WarningNotice = defineComponent((props: WarningNoticeProps) => {
  const expanded = ref(false)
  const open = computed(() => props.items.length > 0 && expanded.value)
  watch(() => props.items.length, count => { if (!count) expanded.value = false })
  const anchor = shallowRef<HTMLSpanElement | null>(null)
  const panel = shallowRef<HTMLDivElement | null>(null)
  const id = useId()
  const anchorName = `--dsh-warning-notice-${id.replace(/[^\w-]/g, '')}`
  useDismissOnOutsidePointer(anchor, () => open.value, () => { expanded.value = false }, panel)
  const closeDetails = (): void => {
    expanded.value = false
    anchor.value?.querySelector('button')?.focus()
  }
  watch([open, panel], () => { if (open.value) panel.value?.focus() }, { flush: 'post' })
  return () => {
    const { items, triggerLabel: label } = props
    if (!items.length) return null
    return h(Fragment, {}, [
      h(Tooltip, {
        'label': label,
        'side': 'bottom',
        'delayMs': 500,
        'disabled': open.value,
      }, {
        default: () => [
          h('span', {
            'ref': anchor,
            'style': { anchorName },
            'class': css.anchor,
            [`data-${props.marker}-warning`]: '',
          }, [
            h('button', {
              'type': 'button',
              'class': clsx(common.tool, css.warning),
              'aria-label': label,
              'aria-expanded': open.value,
              'aria-controls': open.value ? id : undefined,
              'aria-haspopup': 'dialog',
              'onClick': () => { expanded.value = !expanded.value },
            }, [
              h(IconWarningTriangleOutlineRegular, {}),
            ]),
          ]),
        ],
      }),
      open.value && h(Teleport, { to: anchor.value?.ownerDocument.body ?? document.body }, [h('div', {
        'ref': panel,
        'id': id,
        'role': 'dialog',
        'aria-labelledby': `${id}-title`,
        'aria-describedby': `${id}-description`,
        'tabindex': -1,
        'class': css.panel,
        'style': { positionAnchor: anchorName },
        'onKeydown': (event: KeyboardEvent) => { if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          closeDetails()
        } },
        'onFocusout': (event: FocusEvent) => {
          if (event.relatedTarget instanceof Node && event.currentTarget instanceof HTMLElement &&
            !event.currentTarget.contains(event.relatedTarget)
                    && !anchor.value?.contains(event.relatedTarget))
            expanded.value = false
        },
      }, [
        h('div', {
          'class': css.panelHeader,
        }, [
          h('h3', {
            'id': `${id}-title`,
          }, [
            props.title,
          ]),
          h(Button, {
            'size': 'sm',
            'aria-label': props.closeLabel,
            'onClick': closeDetails,
          }, { icon: () => h(IconCloseOutlineRegular) }),
        ]),
        h('p', {
          'id': `${id}-description`,
          'class': css.description,
        }, [
          props.description,
        ]),
        h('p', {
          'class': css.count,
        }, [
          props.countLabel,
        ]),
        h('ul', {
          'class': css.items,
        }, [
          items.map(item => h('li', { key: item }, item)),
        ]),
      ])]),
    ])
  }
}, { name: 'WarningNotice', inheritAttrs: false, props: ['items','marker','triggerLabel','title','description','countLabel','closeLabel'] })
