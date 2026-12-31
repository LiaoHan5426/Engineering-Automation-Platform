/** Built-in Computer Use settings and profile switch (Vue 3). */
import { defineComponent, Fragment, h, shallowRef } from 'vue'
import type { OwnerOf, PropsLocale, PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
import { IconWarningOutlineRegular, Switch, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PluginConfigViewProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { PermissionPanel, PermissionSetup, type PermissionPanelProps } from './PermissionPanel.tsx'
import preview from './assets/preview.svg'
import previewZh from './assets/preview.zh.svg'

export const ComputerUsePreview = defineComponent(
  (props: PropsLocale<'cuaPermissions'> & PropsRenderFactories & { readonly chinese: () => boolean }) => {
    return () =>
      h('div', { 'data-detail-document': '' }, [
        props.renderFactorySlot('plugins.detail.preview', {
          title: props.t('computerUse'),
          image: {
            src: props.chinese() ? previewZh : preview,
            alt: props.t('computerUseDescription'),
          },
        }),
      ])
  },
  { props: ['t', 'renderFactorySlot', 'chinese'], inheritAttrs: false },
)

export const ComputerUseSettings = defineComponent(
  (props: PermissionPanelProps & PluginConfigViewProps) => {
    const enabled = props.useCuaInputPreference(state => state.value?.enabled === true)
    return () => {
      if (props.view === 'summary') return props.t('computerUseDescription')
      return enabled.value ? h(PermissionPanel, { ...props }) : null
    }
  },
  {
    props: [
      'view',
      't',
      'useCuaPermissions',
      'useCuaDefaultPreset',
      'useCuaInputPreference',
      'desktopApp',
      'refresh',
      'requestPermission',
      'requestApplication',
      'revokeApplication',
      'openSettings',
      'dismissPrompt',
      'setPtcDefault',
      'setPersistentPtc',
      'setSystemInputBlocked',
      'setPreviewBlocked',
      'setAnimationsBlocked',
    ],
    inheritAttrs: false,
  },
)

export const ComputerUseControl = defineComponent(
  (
    props: PermissionPanelProps &
      OwnerOf<'plugins.item.control'> &
      PropsRenderFactories & {
        readonly setEnabled: (on: boolean) => Promise<boolean>
        readonly openDetails: () => void
      },
  ) => {
    const form = props.useCuaInputPreference(state => state)
    const changing = props.useCuaPermissions(state => state.changing)
    const setup = shallowRef(false)
    const failure = shallowRef<'failedEnable' | 'failedDisable' | null>(null)
    const clearFailure = () => {
      failure.value = null
    }
    const save = async (enabled: boolean) => {
      clearFailure()
      const saved = await props.setEnabled(enabled).catch(() => false)
      if (saved) setup.value = enabled
      else failure.value = enabled ? 'failedEnable' : 'failedDisable'
    }
    const change = (enabled: boolean) => {
      void save(enabled)
    }
    const dismiss = () => {
      setup.value = false
    }
    const show = () => {
      setup.value = false
      props.openDetails()
    }

    return () => {
      const checked = form.value.value?.enabled === true
      const toggle = {
        label: props.t('enableComputerUse'),
        checked,
        disabled: !form.value.writable || changing.value,
        onChange: change,
      }
      return h(Fragment, null, [
        props.view === 'detail'
          ? props.renderFactorySlot('plugins.detail.toggle', { ...toggle, primary: true, busy: changing.value })
          : h(Switch, toggle),
        failure.value !== null
          ? h(Toast, {
              text: props.t(failure.value),
              icon: h(IconWarningOutlineRegular),
              onDone: clearFailure,
            })
          : null,
        setup.value && checked
          ? h(PermissionSetup, {
              t: props.t,
              useCuaPermissions: props.useCuaPermissions,
              refresh: props.refresh,
              requestPermission: props.requestPermission,
              requestApplication: props.requestApplication,
              revokeApplication: props.revokeApplication,
              openSettings: props.openSettings,
              dismissPrompt: props.dismissPrompt,
              onDismiss: dismiss,
              onOpenDetails: show,
            })
          : null,
      ])
    }
  },
  {
    props: [
      'view',
      't',
      'renderFactorySlot',
      'useCuaPermissions',
      'useCuaDefaultPreset',
      'useCuaInputPreference',
      'desktopApp',
      'refresh',
      'requestPermission',
      'requestApplication',
      'revokeApplication',
      'openSettings',
      'dismissPrompt',
      'setPtcDefault',
      'setPersistentPtc',
      'setSystemInputBlocked',
      'setPreviewBlocked',
      'setAnimationsBlocked',
      'setEnabled',
      'openDetails',
    ],
    inheritAttrs: false,
  },
)
