/** Menu search input with a leading magnifier and an optional clear button. */
import { defineComponent, h, type PropType, type Ref } from 'vue'
import clsx from 'clsx'
import { IconCloseFillRegular, IconSearchOutlineRegular } from './icons/index.tsx'
import css from './SearchField.module.css'

export const SearchField = defineComponent({
  name: 'SearchField',
  inheritAttrs: false,
  props: {
    inputRef: Object as PropType<Ref<HTMLInputElement | null>>,
    rootRef: Object as PropType<Ref<HTMLDivElement | null>>,
    className: String,
    placeholder: { type: String, required: true },
    value: { type: String, required: true },
    onChange: { type: Function as PropType<(value: string) => void>, required: true },
    clearLabel: String,
    onClear: { type: Function as PropType<() => void>, required: true },
    role: String,
    ariaLabel: String,
  },
  setup(props, { attrs }) {
    return () =>
      h(
        'div',
        {
          ref: (el) => {
            if (props.rootRef) props.rootRef.value = el instanceof HTMLDivElement ? el : null
          },
          'data-search-field': '',
          class: clsx(css.field, props.className),
        },
        [
          h('span', { class: css.leading, 'aria-hidden': 'true' }, [h(IconSearchOutlineRegular, { size: 14 })]),
          h('input', {
            ...attrs,
            ...(props.role === undefined ? {} : { role: props.role }),
            ...(props.ariaLabel === undefined ? {} : { 'aria-label': props.ariaLabel }),
            ref: (el) => {
              if (props.inputRef) props.inputRef.value = el instanceof HTMLInputElement ? el : null
            },
            class: css.input,
            type: 'text',
            placeholder: props.placeholder,
            value: props.value,
            onInput: (event: Event) => {
              if (event.target instanceof HTMLInputElement) props.onChange(event.target.value)
            },
          }),
          props.clearLabel !== undefined
            ? h(
                'button',
                {
                  type: 'button',
                  class: css.clear,
                  'aria-label': props.clearLabel,
                  onClick: (event: MouseEvent) => {
                    event.stopPropagation()
                    props.onClear()
                  },
                },
                [h(IconCloseFillRegular)],
              )
            : null,
        ],
      )
  },
})
