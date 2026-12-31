/** Native permission status, runtime preferences, and revocable application consent on the existing plugin page. */
import { defineComponent, Fragment, h, onBeforeUnmount, onMounted, ref, useId, watchEffect, type PropType, type VNodeChild } from 'vue'
import { Button, IconLayersOutlineRegular, IconSettingsOutlineRegular, IconWarningOutlineRegular, Modal, Switch, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { assertNever } from '@deepseek-ai/dsh-util-values'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type { ConfigForm } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { CuaApplicationGrant, CuaSystemPermissionState } from '../access-types.ts'
import type { PermissionFace, PermissionView } from './controller.ts'
import type { CuaPermissionLocaleKey, NS } from './locales.ts'
import css from './PermissionPanel.module.css'

/** Renderer-bound permission observation and localized controls. */
export type PermissionProps = InjectFace<PermissionFace> & PropsLocale<typeof NS>

/** Navigation and dismissal for the permissions required on first use. */
export type PermissionSetupProps = PermissionProps & { onDismiss: () => void; onOpenDetails: () => void }

/** Fields of the ui-cua profile entry that the permission page edits. */
export interface CuaPreferences {
  enabled: boolean
  blockSystemInput: boolean
  blockPreview: boolean
  blockAnimations: boolean
}

/** The permission page lets the user toggle live previews, operation animations, and system input requests. */
export type PermissionPanelProps = PermissionProps & InjectFace<{
  hooks: { cuaInputPreference: ConfigForm<CuaPreferences> }
  /** Whether this Client runs in the Desktop application, the only place live previews are cast. */
  desktopApp: boolean
  setSystemInputBlocked: (blocked: boolean) => Promise<boolean>
  setPreviewBlocked: (blocked: boolean) => Promise<boolean>
  setAnimationsBlocked: (blocked: boolean) => Promise<boolean>
}>

function usePreferenceWrite(write: (blocked: boolean) => Promise<boolean>, t: PermissionProps['t']) {
  const saving = ref(false)
  const error = ref<string | null>(null)
  const save = async (blocked: boolean) => {
    saving.value = true
    error.value = null
    try {
      if (!await write(blocked)) error.value = t('inputNotSaved')
    } catch (err) {
      error.value = err instanceof Error ? err.message : String(err)
    } finally {
      saving.value = false
    }
  }
  return { saving, error, save }
}

function systemInputShown(state: PermissionView): boolean {
  return state.systemInput.value?.blocked !== null
}

function featureShown(query: PermissionView['previewAvailable']): boolean {
  return query.value ?? query.error === null
}

function IntroParagraph({ t }: Pick<PermissionProps, 't'>) {
  const [before, after] = t('intro').split('{caution}')
  return h('p', null, [before, h('strong', { class: css.introCaution }, t('introCaution')), after])
}

const TogglePreference = defineComponent({
  name: 'TogglePreference',
  props: {
    t: { type: Function as PropType<PermissionPanelProps['t']>, required: true },
    useCuaPermissions: { type: Function as PropType<PermissionPanelProps['useCuaPermissions']>, required: true },
    useCuaInputPreference: { type: Function as PropType<PermissionPanelProps['useCuaInputPreference']>, required: true },
    availability: { type: String as PropType<'previewAvailable' | 'animationsAvailable'>, required: true },
    field: { type: String as PropType<'blockPreview' | 'blockAnimations'>, required: true },
    titleKey: { type: String as PropType<CuaPermissionLocaleKey>, required: true },
    bodyKey: { type: String as PropType<CuaPermissionLocaleKey>, required: true },
    write: { type: Function as PropType<(blocked: boolean) => Promise<boolean>>, required: true },
  },
  setup(props) {
    const state = props.useCuaPermissions(value => value)
    const form = props.useCuaInputPreference(value => value)
    const { saving, error, save } = usePreferenceWrite(props.write, props.t)
    const descriptionId = useId()
    const saveVisible = (visible: boolean) => { void save(!visible) }
    return () => {
      const s = state.value
      const f = form.value
      const query = s[props.availability]
      return h('div', null, [
        h('div', { class: css.permission }, [
          h('div', null, [
            h('strong', null, props.t(props.titleKey)),
            h('p', { id: descriptionId }, props.t(props.bodyKey)),
          ]),
          h(Switch, {
            checked: f.value?.[props.field] !== true,
            label: props.t(props.titleKey),
            describedBy: descriptionId,
            class: query.value === null ? css.pendingHint : undefined,
            disabled: f.status !== 'ready' || !f.writable || query.value === null || s.changing || saving.value,
            onChange: saveVisible,
          }),
        ]),
        error.value !== null
          ? h('div', { class: css.notice, role: 'alert' }, [
              h('span', { class: css.error }, props.t('settingFailed', { message: error.value })),
            ])
          : null,
      ])
    }
  },
})

const SystemInputSetting = defineComponent({
  name: 'SystemInputSetting',
  props: {
    t: { type: Function as PropType<PermissionPanelProps['t']>, required: true },
    useCuaPermissions: { type: Function as PropType<PermissionPanelProps['useCuaPermissions']>, required: true },
    useCuaInputPreference: { type: Function as PropType<PermissionPanelProps['useCuaInputPreference']>, required: true },
    setSystemInputBlocked: { type: Function as PropType<PermissionPanelProps['setSystemInputBlocked']>, required: true },
    refresh: { type: Function as PropType<PermissionPanelProps['refresh']>, required: true },
  },
  setup(props) {
    const state = props.useCuaPermissions(value => value)
    const form = props.useCuaInputPreference(value => value)
    const { saving, error, save } = usePreferenceWrite(props.setSystemInputBlocked, props.t)
    const saveAllowed = (allowed: boolean) => { void save(!allowed) }
    return () => {
      const s = state.value
      if (!systemInputShown(s)) return null
      const f = form.value
      const { systemInput, changing } = s
      const failure = systemInput.error ?? error.value
      return h('div', null, [
        h('div', { class: css.permission }, [
          h('div', null, [
            h('strong', null, props.t('allowInputTitle')),
            h('p', null, props.t('allowInputBody')),
          ]),
          h(Switch, {
            checked: systemInput.value?.blocked === false,
            label: props.t('allowInputTitle'),
            class: systemInput.value === null ? css.pendingHint : undefined,
            disabled: f.status !== 'ready' || !f.writable || !systemInput.value?.writable || changing || saving.value || systemInput.busy || systemInput.error !== null,
            onChange: saveAllowed,
          }),
        ]),
        failure !== null
          ? h('div', { class: css.notice, role: 'alert' }, [
              h('span', { class: css.error }, props.t('settingFailed', { message: failure })),
              systemInput.error !== null
                ? h(Button, { size: 'sm', variant: 'outline', onClick: props.refresh }, () => props.t('retry'))
                : null,
            ])
          : null,
      ])
    }
  },
})

const PreferencesSection = defineComponent({
  name: 'PreferencesSection',
  props: {
    t: { type: Function as PropType<PermissionPanelProps['t']>, required: true },
    useCuaPermissions: { type: Function as PropType<PermissionPanelProps['useCuaPermissions']>, required: true },
    useCuaInputPreference: { type: Function as PropType<PermissionPanelProps['useCuaInputPreference']>, required: true },
    desktopApp: { type: Boolean, required: true },
    setSystemInputBlocked: { type: Function as PropType<PermissionPanelProps['setSystemInputBlocked']>, required: true },
    setPreviewBlocked: { type: Function as PropType<PermissionPanelProps['setPreviewBlocked']>, required: true },
    setAnimationsBlocked: { type: Function as PropType<PermissionPanelProps['setAnimationsBlocked']>, required: true },
    refresh: { type: Function as PropType<PermissionPanelProps['refresh']>, required: true },
  },
  setup(props) {
    const state = props.useCuaPermissions(value => value)
    return () => {
      const s = state.value
      const showPreview = props.desktopApp && featureShown(s.previewAvailable)
      const showAnimations = featureShown(s.animationsAvailable)
      if (!showPreview && !showAnimations && !systemInputShown(s)) return null
      return h('section', { class: css.panel, 'aria-label': props.t('preferencesTitle') }, [
        h('h3', null, props.t('preferencesTitle')),
        h('div', { class: css.card }, [
          showPreview
            ? h(TogglePreference, {
                t: props.t,
                useCuaPermissions: props.useCuaPermissions,
                useCuaInputPreference: props.useCuaInputPreference,
                availability: 'previewAvailable',
                field: 'blockPreview',
                titleKey: 'showPreviewTitle',
                bodyKey: 'showPreviewBody',
                write: props.setPreviewBlocked,
              })
            : null,
          showAnimations
            ? h(TogglePreference, {
                t: props.t,
                useCuaPermissions: props.useCuaPermissions,
                useCuaInputPreference: props.useCuaInputPreference,
                availability: 'animationsAvailable',
                field: 'blockAnimations',
                titleKey: 'showAnimationsTitle',
                bodyKey: 'showAnimationsBody',
                write: props.setAnimationsBlocked,
              })
            : null,
          h(SystemInputSetting, {
            t: props.t,
            useCuaPermissions: props.useCuaPermissions,
            useCuaInputPreference: props.useCuaInputPreference,
            setSystemInputBlocked: props.setSystemInputBlocked,
            refresh: props.refresh,
          }),
        ]),
      ])
    }
  },
})

function ApplicationIcon({ app, icons, iconsBusy, iconsFailed }: {
  app: CuaApplicationGrant
  icons: Record<string, string> | null
  iconsBusy: boolean
  iconsFailed: boolean
}) {
  const iconPath = app.iconPath ?? app.executablePath
  const icon = iconPath === undefined ? undefined : icons?.[iconPath]
  if (icon !== undefined) {
    return h('img', { src: icon, alt: '', width: 32, height: 32, draggable: false, 'data-cua-app-icon': 'resolved' })
  }
  if (iconPath === undefined || iconsFailed || (icons !== null && !iconsBusy)) {
    return h('span', { class: css.iconUnavailable, 'aria-hidden': 'true', 'data-cua-app-icon': 'unavailable' }, [
      h(IconWarningOutlineRegular, { size: 22 }),
    ])
  }
  return h('span', { class: css.iconPlaceholder, 'aria-hidden': 'true', 'data-cua-app-icon': 'placeholder' }, [
    h(IconLayersOutlineRegular, { size: 24 }),
  ])
}

function Applications({ title, apps, icons, iconsBusy, iconsFailed, onAction, label, disabled }: {
  title: string
  apps: readonly CuaApplicationGrant[]
  icons: Record<string, string> | null
  iconsBusy: boolean
  iconsFailed: boolean
  disabled: boolean
  label: string
  onAction: PermissionProps['revoke']
}) {
  return h('section', { class: css.group }, [
    h('h4', null, title),
    h('ul', { class: css.apps }, apps.map(app => h('li', { key: app.id }, [
      h('div', { class: css.application, title: app.executablePath }, [
        ApplicationIcon({ app, icons, iconsBusy, iconsFailed }),
        h('strong', null, app.name),
      ]),
      h(Button, { size: 'sm', variant: 'outline', disabled, onClick: () => onAction(app.id) }, () => label),
    ]))),
  ])
}

function PermissionDescription({ application, permission, loading = false, t }: Pick<PermissionProps, 't'> & {
  application: Extract<CuaSystemPermissionState, { platform: 'darwin' }>['launchApplication']
  permission: 'accessibility' | 'screenRecording'
  loading?: boolean
}) {
  if (application === undefined && !loading) {
    return h('p', null, t(permission === 'accessibility' ? 'accessibilityUse' : 'screenRecordingUse'))
  }
  const [before, after] = t(permission === 'accessibility' ? 'accessibilityPermission' : 'screenRecordingPermission').split('{application}')
  return h('p', null, [
    before,
    h('span', { class: css.applicationBadge }, application === undefined
      ? [h('span', { class: css.appPlaceholder })]
      : [
          application.icon !== undefined ? h('img', { src: application.icon, alt: '', width: 20, height: 20, draggable: false }) : null,
          h('span', null, application.name),
        ]),
    after,
  ])
}

function PermissionAction({ permission, granted, busy, request, openSettings, t }: Pick<PermissionProps, 'request' | 'openSettings' | 't'> & {
  permission: 'accessibility' | 'screenRecording'
  granted: boolean | null
  busy: boolean
}) {
  if (granted === false) {
    return h(Button, { size: 'sm', variant: 'primary', class: css.permissionAction, disabled: busy, onClick: () => request(permission) }, () => t('request'))
  }
  return h(Button, { size: 'sm', variant: 'outline', class: css.permissionAction, disabled: busy, title: t('settings'), onClick: () => openSettings(permission) }, () => [
    t(granted === true ? 'granted' : 'unknown'),
    h(IconSettingsOutlineRegular, { size: 14, 'aria-hidden': 'true' }),
  ])
}

function UnknownStatus({ loading, t }: Pick<PermissionProps, 't'> & { loading: boolean }) {
  return (['accessibility', 'screenRecording'] as const).map((permission) => {
    const use = t(permission === 'accessibility' ? 'accessibilityUse' : 'screenRecordingUse')
    return h('div', { class: css.permission, key: permission, role: 'group', 'aria-label': use }, [
      loading
        ? h('div', { class: css.skeletonCopy, 'aria-hidden': 'true' }, [
            h('strong', null, t(permission)),
            PermissionDescription({ application: undefined, permission, loading: true, t }),
          ])
        : h('div', null, [h('strong', null, use)]),
      loading
        ? h('span', { class: css.buttonPlaceholder, 'aria-hidden': 'true' })
        : h('span', null, t('unknown')),
    ])
  })
}

function NoticeBox({ tone, role, title, body, action }: {
  tone: 'warn' | 'danger'
  role: 'note' | 'alert'
  title: string
  body: string
  action?: VNodeChild
}) {
  const danger = tone === 'danger'
  return h('div', { class: danger ? css.dangerNotice : css.caution, role }, [
    h('div', { class: css.noticeMain }, [
      h('span', { class: danger ? css.dangerIcon : css.cautionIcon, 'aria-hidden': 'true' }, [
        h(IconWarningOutlineRegular, { size: 14 }),
      ]),
      h('div', { class: css.cautionBody }, [
        h('p', { class: css.cautionTitle }, title),
        h('p', null, body),
      ]),
    ]),
    action,
  ])
}

function WindowsGuidance({ system, error, busy, refresh, t }: Pick<PermissionProps, 'refresh' | 't'> & {
  system: Extract<CuaSystemPermissionState, { platform: 'windows' }> | null
  error: string | null
  busy: boolean
}) {
  return h('div', { class: css.guidance, 'data-cua-guidance': '' }, [
    error !== null
      ? NoticeBox({
          tone: 'danger',
          role: 'alert',
          title: t('windowsHelperFailed', { message: error }),
          body: t('queryFailedHint'),
          action: h(Button, { size: 'sm', variant: 'outline', disabled: busy, onClick: refresh }, () => t('retry')),
        })
      : null,
    error === null && system !== null
      ? h(Fragment, null, [
          system.sessionLocked === true
            ? NoticeBox({ tone: 'danger', role: 'note', title: t('windowsLockedTitle'), body: t('windowsLockedBody') })
            : null,
          system.sessionLocked === null
            ? NoticeBox({ tone: 'danger', role: 'note', title: t('windowsSessionUnknownTitle'), body: t('windowsSessionUnknown') })
            : null,
          system.sessionLocked === false && !system.captureAvailable
            ? NoticeBox({ tone: 'warn', role: 'note', title: t('windowsCaptureUnavailableTitle'), body: t('windowsCaptureUnavailableNotice') })
            : null,
        ])
      : null,
    IntroParagraph({ t }),
    h('p', null, t('windowsInstructions')),
    error === null && system !== null && !system.elevated ? h('p', null, t('standardPrivileges')) : null,
    h('p', null, t('ptcRecommendation')),
  ])
}

function systemReady(system: CuaSystemPermissionState): boolean {
  switch (system.platform) {
    case 'darwin': return system.accessibility && system.screenRecording
    case 'windows': return system.sessionLocked === false && system.captureAvailable
    /* v8 ignore next -- Native permission responses validate the closed platform union. */
    default: return assertNever(system)
  }
}

/** @param props Host observation and explicit user actions. @returns Permission controls without automatic system prompts. */
export const PermissionPanel = defineComponent({
  name: 'PermissionPanel',
  props: {
    t: { type: Function as PropType<PermissionPanelProps['t']>, required: true },
    useCuaPermissions: { type: Function as PropType<PermissionPanelProps['useCuaPermissions']>, required: true },
    useCuaInputPreference: { type: Function as PropType<PermissionPanelProps['useCuaInputPreference']>, required: true },
    desktopApp: { type: Boolean, required: true },
    refresh: { type: Function as PropType<PermissionPanelProps['refresh']>, required: true },
    request: { type: Function as PropType<PermissionPanelProps['request']>, required: true },
    openSettings: { type: Function as PropType<PermissionPanelProps['openSettings']>, required: true },
    revoke: { type: Function as PropType<PermissionPanelProps['revoke']>, required: true },
    retryApproval: { type: Function as PropType<PermissionPanelProps['retryApproval']>, required: true },
    dismissToast: { type: Function as PropType<PermissionPanelProps['dismissToast']>, required: true },
    setSystemInputBlocked: { type: Function as PropType<PermissionPanelProps['setSystemInputBlocked']>, required: true },
    setPreviewBlocked: { type: Function as PropType<PermissionPanelProps['setPreviewBlocked']>, required: true },
    setAnimationsBlocked: { type: Function as PropType<PermissionPanelProps['setAnimationsBlocked']>, required: true },
  },
  setup(props) {
    const state = props.useCuaPermissions(value => value)
    onMounted(() => {
      props.refresh()
      window.addEventListener('focus', props.refresh)
    })
    onBeforeUnmount(() => {
      window.removeEventListener('focus', props.refresh)
    })
    return () => {
      const s = state.value
      const { t, refresh } = props
      const observed = s.system.value
      const windows = observed?.platform === 'windows' || (observed === null && s.windowsProvider.value === true)
      const apps = s.applications.value
      const transitioning = s.changing
      const busy = transitioning || s.system.busy
      const appsBusy = transitioning || s.applications.busy
      const platformPending = observed === null && s.system.error !== null
        && s.windowsProvider.value === null && s.windowsProvider.error === null
      const loading = observed === null && (s.system.error === null || platformPending)
      const mac = observed?.platform === 'darwin' ? observed : null
      const win = observed?.platform === 'windows' ? observed : null
      const application = s.system.error !== null ? undefined : mac?.launchApplication
      const providerError = observed === null ? s.windowsProvider.error : null
      return h('div', { class: css.panels, 'data-cua-settings': '', 'aria-busy': transitioning || s.busy || loading }, [
        windows ? WindowsGuidance({ system: win, error: s.system.error, busy, refresh, t }) : null,
        !windows
          ? h(Fragment, null, [
              h('div', { class: css.guidance, 'data-cua-guidance': '' }, [
                IntroParagraph({ t }),
                h('p', null, t('ptcRecommendation')),
              ]),
              h('section', { class: css.panel, 'aria-label': t('title') }, [
                h('h3', null, t('title')),
                s.system.error !== null && !platformPending
                  ? NoticeBox({
                      tone: 'danger',
                      role: 'alert',
                      title: providerError === null
                        ? t('queryFailed', { message: s.system.error })
                        : t('providerLookupFailed', { message: providerError }),
                      body: t('queryFailedHint'),
                      action: h(Button, { size: 'sm', variant: 'outline', disabled: busy, onClick: refresh }, () => t('retry')),
                    })
                  : null,
                observed !== null || loading
                  ? h('p', { class: observed === null ? css.pendingHint : undefined, 'aria-hidden': observed === null ? 'true' : undefined }, t('permissionsIntro'))
                  : null,
                h('div', { class: css.card }, mac === null
                  ? UnknownStatus({ loading, t })
                  : (['accessibility', 'screenRecording'] as const).map(permission => h('div', { class: css.permission, key: permission, role: 'group', 'aria-label': t(permission) }, [
                      h('div', null, [
                        h('strong', null, t(permission)),
                        PermissionDescription({ application, permission, t }),
                      ]),
                      PermissionAction({
                        permission,
                        granted: s.system.error !== null ? null : mac[permission],
                        busy,
                        request: props.request,
                        openSettings: props.openSettings,
                        t,
                      }),
                    ]))),
              ]),
            ])
          : null,
        h(PreferencesSection, {
          t: props.t,
          useCuaPermissions: props.useCuaPermissions,
          useCuaInputPreference: props.useCuaInputPreference,
          desktopApp: props.desktopApp,
          setSystemInputBlocked: props.setSystemInputBlocked,
          setPreviewBlocked: props.setPreviewBlocked,
          setAnimationsBlocked: props.setAnimationsBlocked,
          refresh: props.refresh,
        }),
        h('section', { class: css.panel, 'aria-label': t('applicationsTitle') }, [
          h('h3', null, t('applicationsTitle')),
          h('div', { class: css.card }, [
            (['applications', 'icons'] as const).map(key => s[key].error !== null
              ? h('div', { class: css.notice, role: 'alert', key }, [
                  h('span', { class: css.error }, t(key === 'applications' ? 'applicationsFailed' : 'iconsFailed', { message: s[key].error })),
                  h(Button, { size: 'sm', variant: 'outline', disabled: transitioning || s[key].busy, onClick: refresh }, () => t('retry')),
                ])
              : null),
            apps === null
              ? h('p', { class: css.emptyState }, [h('span', { class: css.appsPlaceholder, 'aria-hidden': 'true' }, t('noApps'))])
              : h(Fragment, null, [
                  apps.allowedApps.length === 0 && apps.blockedApps.length === 0 ? h('p', { class: css.emptyState }, t('noApps')) : null,
                  apps.allowedApps.length > 0
                    ? Applications({
                        title: t('allowedApps'),
                        apps: apps.allowedApps,
                        icons: s.icons.value,
                        iconsBusy: s.icons.busy,
                        iconsFailed: s.icons.error !== null,
                        onAction: props.revoke,
                        label: t('revoke'),
                        disabled: appsBusy || !apps.persistentAvailable,
                      })
                    : null,
                  apps.blockedApps.length > 0
                    ? Applications({
                        title: t('blockedApps'),
                        apps: apps.blockedApps,
                        icons: s.icons.value,
                        iconsBusy: s.icons.busy,
                        iconsFailed: s.icons.error !== null,
                        onAction: props.retryApproval,
                        label: t('retryApproval'),
                        disabled: appsBusy,
                      })
                    : null,
                ]),
          ]),
        ]),
      ])
    }
  },
})

/**
 * @param props Permission observation and activation navigation callbacks.
 * @returns Setup guidance when system permissions need attention.
 */
export const PermissionSetup = defineComponent({
  name: 'PermissionSetup',
  props: {
    t: { type: Function as PropType<PermissionSetupProps['t']>, required: true },
    refresh: { type: Function as PropType<PermissionSetupProps['refresh']>, required: true },
    useCuaPermissions: { type: Function as PropType<PermissionSetupProps['useCuaPermissions']>, required: true },
    request: { type: Function as PropType<PermissionSetupProps['request']>, required: true },
    openSettings: { type: Function as PropType<PermissionSetupProps['openSettings']>, required: true },
    revoke: { type: Function as PropType<PermissionSetupProps['revoke']>, required: true },
    retryApproval: { type: Function as PropType<PermissionSetupProps['retryApproval']>, required: true },
    dismissToast: { type: Function as PropType<PermissionSetupProps['dismissToast']>, required: true },
    onDismiss: { type: Function as PropType<PermissionSetupProps['onDismiss']>, required: true },
    onOpenDetails: { type: Function as PropType<PermissionSetupProps['onOpenDetails']>, required: true },
  },
  setup(props) {
    const state = props.useCuaPermissions(value => value.system)
    onMounted(() => { props.refresh() })
    watchEffect(() => {
      const s = state.value
      const ready = s.value !== null && s.error === null && systemReady(s.value)
      if (ready && !s.busy) props.onDismiss()
    })
    return () => {
      const s = state.value
      const { t, onDismiss, onOpenDetails } = props
      const ready = s.value !== null && s.error === null && systemReady(s.value)
      return h(Modal, {
        open: !ready && (s.value !== null || (!s.busy && s.error !== null)),
        title: t(s.value?.platform === 'windows' ? 'windowsSetupTitle' : 'setupTitle'),
        closeLabel: t('close'),
        onClose: onDismiss,
      }, {
        default: () => h('p', null, t(s.error !== null ? 'setupQueryFailed' : s.value?.platform !== 'windows' ? 'setupBody'
          : s.value.sessionLocked === null ? 'windowsSessionUnknown'
            : s.value.sessionLocked ? 'windowsSetupBody' : 'windowsCaptureUnavailable')),
        footer: () => [
          h(Button, { variant: 'ghost', onClick: onDismiss }, () => t('later')),
          h(Button, { variant: 'primary', 'data-modal-autofocus': '', onClick: onOpenDetails }, () => t('openSetup')),
        ],
      })
    }
  },
})

/** @param props Shared operation outcome, independent of page lifetime. @returns The existing global toast presentation. */
export const PermissionToast = defineComponent({
  name: 'PermissionToast',
  props: {
    t: { type: Function as PropType<PermissionProps['t']>, required: true },
    useCuaPermissions: { type: Function as PropType<PermissionProps['useCuaPermissions']>, required: true },
    refresh: { type: Function as PropType<PermissionProps['refresh']>, required: true },
    request: { type: Function as PropType<PermissionProps['request']>, required: true },
    openSettings: { type: Function as PropType<PermissionProps['openSettings']>, required: true },
    revoke: { type: Function as PropType<PermissionProps['revoke']>, required: true },
    retryApproval: { type: Function as PropType<PermissionProps['retryApproval']>, required: true },
    dismissToast: { type: Function as PropType<PermissionProps['dismissToast']>, required: true },
  },
  setup(props) {
    const toast = props.useCuaPermissions(value => value.toast)
    return () => {
      const current = toast.value
      if (!current) return null
      return h(Toast, {
        key: current.id,
        text: current.kind === 'failed' ? props.t('failed', { message: current.message }) : props.t(current.kind),
        ...(current.kind === 'revoked' ? { tone: 'success' as const } : {}),
        onDone: props.dismissToast,
      })
    }
  },
})
