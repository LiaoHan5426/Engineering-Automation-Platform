import { defineComponent, h, shallowRef, useId, type PropType } from 'vue'
import type { PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { FontRole } from '../theme-settings.ts'
import type { createFontRowStore } from './settings-store.ts'
import { FontFamilyRow } from './FontFamilyRow.tsx'
import { FontSizeRow, type FontSizeRowExpander } from './FontSizeRow.tsx'
import css from './FontSettingsGroup.module.css'

export interface FontSettingsInjected {
  setFontFamily: (role: FontRole, value: string) => void
  setFontSize: (role: FontRole, px: number) => void
}

export type FontSettingsGroupProps =
  PropsRuntime<'settings.general.item'> &
  PropsStore<ReturnType<typeof createFontRowStore>> &
  PropsLocale<'settings.theme'> &
  FontSettingsInjected

export const FontSettingsGroup = defineComponent({
  name: 'FontSettingsGroup',
  inheritAttrs: false,
  props: {
    t: { type: Function as PropType<FontSettingsGroupProps['t']>, required: true },
    useStore: { type: Function as PropType<FontSettingsGroupProps['useStore']>, required: true },
    setFontFamily: { type: Function as PropType<FontSettingsInjected['setFontFamily']>, required: true },
    setFontSize: { type: Function as PropType<FontSettingsInjected['setFontSize']>, required: true },
  },
  setup(props) {
    const open = shallowRef(false)
    const regionId = useId()
    const family = (role: FontRole) =>
      h(FontFamilyRow, {
        t: props.t,
        useStore: props.useStore,
        role,
        setFontFamily: (value: string) => {
          props.setFontFamily(role, value)
        },
      })
    const size = (role: FontRole, expander?: FontSizeRowExpander) =>
      h(FontSizeRow, {
        t: props.t,
        useStore: props.useStore,
        role,
        ...(expander === undefined ? {} : { expander }),
        setFontSize: (px: number) => {
          props.setFontSize(role, px)
        },
      })
    return () =>
      h('div', { class: css.group }, [
        size('text', {
          open: open.value,
          controls: regionId,
          onToggle: () => {
            open.value = !open.value
          },
        }),
        open.value
          ? h('div', { id: regionId }, [
              family('text'),
              family('code'),
              size('code'),
              family('terminal'),
              size('terminal'),
            ])
          : null,
      ])
  },
})
