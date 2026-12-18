import { defineComponent, h, type PropType } from 'vue'
import clsx from 'clsx'
import {
  IconDarkOutlineMedium,
  IconFollowsystemOutlineMedium,
  IconLightOutlineMedium,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ThemePreference } from '../theme-settings.ts'
import type { ThemeKey } from './locales.ts'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { createAppearanceRowStore } from './settings-store.ts'
import css from './AppearanceRow.module.css'

/** Injected business face: the preference write. */
export interface AppearanceRowInjected {
  setTheme: (id: ThemePreference) => void
}

export type AppearanceRowComponentProps =
  PropsRuntime<'settings.general.item'> &
  PropsStore<ReturnType<typeof createAppearanceRowStore>> &
  PropsLocale<'settings.theme'> &
  AppearanceRowInjected

const CUBES: readonly { id: ThemePreference; labelKey: ThemeKey; Icon: typeof IconLightOutlineMedium }[] = [
  { id: 'light', labelKey: 'appearance.light', Icon: IconLightOutlineMedium },
  { id: 'dark', labelKey: 'appearance.dark', Icon: IconDarkOutlineMedium },
  { id: 'system', labelKey: 'appearance.system', Icon: IconFollowsystemOutlineMedium },
]

export const AppearanceRow = defineComponent({
  name: 'AppearanceRow',
  inheritAttrs: false,
  props: {
    t: { type: Function as PropType<AppearanceRowComponentProps['t']>, required: true },
    setTheme: { type: Function as PropType<AppearanceRowInjected['setTheme']>, required: true },
    useStore: { type: Function as PropType<AppearanceRowComponentProps['useStore']>, required: true },
  },
  setup(props) {
    const preference = props.useStore((s) => s.preference)
    return () =>
      h('div', { class: css.group }, [
        h('div', { class: css.title }, props.t('appearance.title')),
        h(
          'div',
          { class: css.cubeRow },
          CUBES.map(({ id, labelKey, Icon }) =>
            h(
              'button',
              {
                key: id,
                type: 'button',
                class: clsx(css.themeCube, preference.value === id && css.selected),
                'aria-pressed': preference.value === id,
                onClick: () => {
                  props.setTheme(id)
                },
              },
              [h(Icon), props.t(labelKey)],
            ),
          ),
        ),
      ])
  },
})
