/** Controlled native checkbox with a caller-owned visible and accessible label. */
import { defineComponent, h, shallowRef, watch, type PropType } from 'vue'
import clsx from 'clsx'
import { IconCheckOutlineRegular } from './icons/index.tsx'
import css from './Checkbox.module.css'

/** Changes request a boolean from the owner; modalAutofocus marks the native input for its owning modal. */
export const Checkbox = defineComponent({
  name: 'Checkbox',
  inheritAttrs: false,
  props: {
    checked: { type: Boolean, required: true },
    onChange: { type: Function as PropType<(next: boolean) => void>, required: true },
    label: { type: String, required: true },
    disabled: Boolean,
    title: String,
    className: String,
    modalAutofocus: Boolean,
    indeterminate: Boolean,
  },
  setup(props) {
    const inputRef = shallowRef<HTMLInputElement | null>(null)
    watch(
      [inputRef, () => props.indeterminate],
      ([el, indet]) => {
        if (el !== null) el.indeterminate = indet
      },
      { flush: 'post', immediate: true },
    )
    return () =>
      h('label', { class: clsx(css.checkbox, props.className), title: props.title }, [
        h('span', { class: css.control }, [
          h('input', {
            ref: inputRef,
            type: 'checkbox',
            checked: props.checked,
            disabled: props.disabled,
            'data-modal-autofocus': props.modalAutofocus || undefined,
            onChange: (event: Event) => {
              if (!props.disabled && event.target instanceof HTMLInputElement) {
                props.onChange(event.target.checked)
                event.target.checked = props.checked
                event.target.indeterminate = props.indeterminate
              }
            },
          }),
          h('span', { class: css.mark, 'aria-hidden': true }, [h(IconCheckOutlineRegular, { size: 12 })]),
          h('span', { class: css.dash, 'aria-hidden': true }),
        ]),
        h('span', props.label),
      ])
  },
})
