import { defineComponent, h, type PropType } from 'vue'
import clsx from 'clsx'
import { Input } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import { normalizeFontFamily, type FontRole } from '../theme-settings.ts'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { createFontRowStore } from './settings-store.ts'
import rowCss from './FontSizeRow.module.css'
import css from './FontFamilyRow.module.css'

export interface FontFamilyRowInjected {
  role: FontRole
  setFontFamily: (value: string) => void
}

export type FontFamilyRowComponentProps =
  PropsRuntime<'settings.general.item'> &
  PropsStore<ReturnType<typeof createFontRowStore>> &
  PropsLocale<'settings.theme'> &
  FontFamilyRowInjected

export const FontFamilyRow = defineComponent({
  name: 'FontFamilyRow',
  inheritAttrs: false,
  props: {
    t: { type: Function as PropType<FontFamilyRowComponentProps['t']>, required: true },
    role: { type: String as PropType<FontRole>, required: true },
    setFontFamily: { type: Function as PropType<FontFamilyRowInjected['setFontFamily']>, required: true },
    useStore: { type: Function as PropType<FontFamilyRowComponentProps['useStore']>, required: true },
  },
  setup(props) {
    const value = props.useStore((s) => s.fontFamilies[props.role])
    const commit = (input: HTMLInputElement): void => {
      input.value = normalizeFontFamily(input.value)
      props.setFontFamily(input.value)
    }
    const blurCommit = (event: FocusEvent): void => {
      if (event.currentTarget instanceof HTMLInputElement) commit(event.currentTarget)
    }
    const commitOnEnter = (event: KeyboardEvent): void => {
      if (event.isComposing || event.keyCode === 229) return
      if (event.key === 'Enter' && event.currentTarget instanceof HTMLInputElement) event.currentTarget.blur()
    }
    return () => {
      const title = props.t(`fontFamily.${props.role}.title`)
      return h('div', { class: clsx(rowCss.row, rowCss.stacked) }, [
        h('div', { class: rowCss.rowText }, [
          h('div', { class: rowCss.title }, title),
          h('div', { class: rowCss.desc }, props.t(`fontFamily.${props.role}.description`)),
        ]),
        h(Input, {
          key: value.value,
          className: css.field as string,
          defaultValue: value.value,
          placeholder: props.t('fontFamily.placeholder'),
          'aria-label': title,
          spellcheck: false,
          autocomplete: 'off',
          maxlength: 200,
          onBlur: blurCommit,
          onKeydown: commitOnEnter,
        }),
      ])
    }
  },
})
