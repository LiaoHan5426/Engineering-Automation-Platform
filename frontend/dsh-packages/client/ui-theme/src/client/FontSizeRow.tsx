import { defineComponent, h, type PropType } from 'vue'
import {
  IconChevronDownOutlineRegular,
  IconChevronUpOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import { FONT_SIZE_SPECS, type FontRole } from '../theme-settings.ts'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { createFontRowStore } from './settings-store.ts'
import css from './FontSizeRow.module.css'

export interface FontSizeRowInjected {
  role: FontRole
  setFontSize: (px: number) => void
}

export interface FontSizeRowExpander {
  open: boolean
  controls: string
  onToggle: () => void
}

export type FontSizeRowComponentProps =
  PropsRuntime<'settings.general.item'> &
  PropsStore<ReturnType<typeof createFontRowStore>> &
  PropsLocale<'settings.theme'> &
  FontSizeRowInjected & {
    expander?: FontSizeRowExpander | undefined
  }

export const FontSizeRow = defineComponent({
  name: 'FontSizeRow',
  inheritAttrs: false,
  props: {
    t: { type: Function as PropType<FontSizeRowComponentProps['t']>, required: true },
    role: { type: String as PropType<FontRole>, required: true },
    setFontSize: { type: Function as PropType<FontSizeRowInjected['setFontSize']>, required: true },
    useStore: { type: Function as PropType<FontSizeRowComponentProps['useStore']>, required: true },
    expander: Object as PropType<FontSizeRowExpander>,
  },
  setup(props) {
    const fontSize = props.useStore((s) => s.fontSizes[props.role])
    return () => {
      const { min, max } = FONT_SIZE_SPECS[props.role]
      const current = fontSize.value
      return h('div', { class: css.row }, [
        h('div', { class: css.rowText }, [
          h('div', { class: css.title }, props.t(`fontSize.${props.role}.title`)),
          h('div', { class: css.desc }, props.t(`fontSize.${props.role}.description`)),
        ]),
        h('div', { class: css.control }, [
          h('div', { class: css.stepper }, [
            h('span', { class: css.value }, String(current)),
            h('span', { class: css.arrows }, [
              h(
                'button',
                {
                  type: 'button',
                  class: css.arrow,
                  'aria-label': props.t(`fontSize.${props.role}.increase`),
                  disabled: current >= max,
                  onClick: () => {
                    props.setFontSize(current + 1)
                  },
                },
                [h(IconChevronUpOutlineRegular, { size: 9 })],
              ),
              h(
                'button',
                {
                  type: 'button',
                  class: css.arrow,
                  'aria-label': props.t(`fontSize.${props.role}.decrease`),
                  disabled: current <= min,
                  onClick: () => {
                    props.setFontSize(current - 1)
                  },
                },
                [h(IconChevronDownOutlineRegular, { size: 9 })],
              ),
            ]),
          ]),
          h('span', { class: css.unit }, props.t('fontSize.unit')),
          props.expander !== undefined
            ? h(
                'button',
                {
                  type: 'button',
                  class: css.expander,
                  'aria-label': props.t('fontSize.more'),
                  title: props.t('fontSize.more'),
                  'aria-expanded': props.expander.open,
                  'aria-controls': props.expander.controls,
                  onClick: props.expander.onToggle,
                },
                [h(IconChevronDownOutlineRegular, { size: 12 })],
              )
            : null,
        ]),
      ])
    }
  },
})
