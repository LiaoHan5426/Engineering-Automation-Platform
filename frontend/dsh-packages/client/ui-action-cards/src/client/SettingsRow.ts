/** General settings row for the switch that offers action cards. */
import { defineComponent, h, ref, type DefineComponent } from 'vue'
import { Button, IconInfoOutlineRegular, Switch, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ConfigFormSnapshot } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { asRef } from './vue-hook.ts'
import css from './SettingsRow.module.css'

/** The Host `action-cards` field this row edits. */
export interface CardSettings {
  enabled: boolean
}

/** Accepted settings and the writer supplied by the plugin. */
export interface SettingsRowInjected {
  hooks: { cardSettings: HostObservable<ConfigFormSnapshot<CardSettings>> }
  /**
   * Write the switch.
   * @param enabled - requested value.
   * @returns whether the Host accepted it; transport failures reject.
   */
  setEnabled(enabled: boolean): Promise<boolean>
}

export type SettingsRowProps = PropsRuntime<'settings.general.group.display.item'>
  & PropsLocale<'actionCards'> & InjectFace<SettingsRowInjected>

/**
 * Render the accepted value; a refused or failed write keeps it and shows an error.
 * @param props - settings hook, writer and localized copy.
 * @returns the General settings row.
 */
export const SettingsRow: DefineComponent<SettingsRowProps> = defineComponent((props: SettingsRowProps) => {
  const settingsRef = asRef(props.useCardSettings(value => value))
  const busy = ref(false)
  const failed = ref(false)
  const changeEnabled = (enabled: boolean): void => {
    failed.value = false
    busy.value = true
    void props.setEnabled(enabled).then((accepted) => { failed.value = !accepted }, () => { failed.value = true })
      .finally(() => { busy.value = false })
  }
  return () => {
    const settings = settingsRef.value
    return h('div', { class: css.row }, [
      h('div', null, [
        h('div', { class: css.title }, props.t('settings.title')),
        h('div', { class: css.description }, [
          h('span', null, props.t('settings.description')),
          h(Tooltip, { label: props.t('settings.details'), side: 'bottom', delayMs: 300, maxWidth: 300, portal: true, openOnClick: true }, () =>
            h(Button, { variant: 'ghost', size: 'sm', class: css.infoButton, 'aria-label': props.t('settings.detailsLabel') }, () =>
              h(IconInfoOutlineRegular, { size: 11, 'aria-hidden': 'true' }),
            ),
          ),
        ]),
        failed.value ? h('div', { role: 'alert' }, props.t('settings.error')) : null,
      ]),
      h(Switch, {
        checked: settings.value?.enabled === true,
        label: props.t('settings.title'),
        disabled: busy.value || settings.status !== 'ready' || !settings.writable,
        onChange: changeEnabled,
      }),
    ])
  }
}, {
  name: 'SettingsRow',
  props: ['useCardSettings', 'setEnabled', 't'],
}) as unknown as DefineComponent<SettingsRowProps>
