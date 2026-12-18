/** General settings row for the switch that turns on the new file preview. */
import { defineComponent, h, shallowRef } from 'vue'
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ConfigFormSnapshot } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from './locales.ts'
import css from './SettingsRow.module.css'

export interface NewFilePreviewSettings {
  newFilePreview: boolean
}

export interface SettingsRowInjected {
  hooks: { newFilePreview: HostObservable<ConfigFormSnapshot<NewFilePreviewSettings>> }
  setEnabled(enabled: boolean): Promise<boolean>
}

export const SettingsRow = defineComponent((props:
  PropsRuntime<'settings.general.group.display.item'> & PropsLocale<'sidebarSourcePreview'> & InjectFace<SettingsRowInjected>) => {
  const snapshot = props.useNewFilePreview(s => s)
  const write = shallowRef<'idle' | 'pending' | 'failed'>('idle')
  const change = (enabled: boolean): void => {
    write.value = 'pending'
    void props.setEnabled(enabled)
      .then(accepted => accepted ? 'idle' as const : 'failed' as const, () => 'failed' as const)
      .then((next) => { write.value = next })
  }
  return () => {
    const { value, status, writable } = snapshot.value
    return h('div', { class: css.row }, [
      h('div', null, [
        h('div', { class: css.title }, props.t('settings.title')),
        write.value === 'failed' ? h('div', { class: css.error, role: 'alert' }, props.t('settings.error')) : null,
      ]),
      h(Switch, {
        label: props.t('settings.title'),
        checked: value?.newFilePreview === true,
        disabled: write.value === 'pending' || status !== 'ready' || !writable,
        onChange: change,
      }),
    ])
  }
}, { props: ['useNewFilePreview', 'setEnabled', 't'], inheritAttrs: false })
