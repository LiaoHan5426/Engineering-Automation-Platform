import { defineComponent, h, type PropType } from 'vue'
import clsx from 'clsx'
import { IconInspectOutlineRegular } from './icons/index.tsx'
import css from './InspectButton.module.css'

/** Props of {@link InspectButton}. */
export interface InspectButtonProps {
  /** Localized action label. */
  label: string
  /** Open the owning row's inspector record. */
  onClick: () => void
  /** Placement class from the owning row. */
  className?: string | undefined
}

/**
 * Render the in-flow pill that opens a process row's inspector record. It
 * stays hidden until a `[data-inspect-scope]` ancestor is hovered or
 * the button has keyboard focus; touch-only devices always show it.
 */
export const InspectButton = defineComponent({
  name: 'InspectButton',
  inheritAttrs: false,
  props: {
    label: { type: String, required: true },
    onClick: { type: Function as PropType<() => void>, required: true },
    className: String,
  },
  setup(props, { attrs }) {
    return () =>
      h(
        'button',
        {
          ...attrs,
          type: 'button',
          class: [clsx(css.button, props.className), attrs.class],
          onClick: props.onClick,
        },
        [h(IconInspectOutlineRegular), props.label],
      )
  },
})
