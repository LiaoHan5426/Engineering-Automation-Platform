/** Immediate device sign-out feedback, visible after closing settings. */
import { defineComponent, h, type DefineComponent } from 'vue'
import { IconWarningOutlineMedium, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, LocaleKeysOf, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { DeviceOperationsFace } from './device-operations.ts'
import type {} from './device-locales.ts'
import { asRef } from './vue-hook.ts'

export type DeviceLogoutToastProps = Pick<InjectFace<DeviceOperationsFace>, 'useDeviceLogout' | 'dismissDeviceNotice'> & PropsLocale<'remoteDevices'>

/**
 * Show the next device-specific sign-out result in the shell.
 * @param props - device notices, dismissal action and localized messages.
 * @returns the active notice, or nothing while there is no result.
 */
export const DeviceLogoutToast: DefineComponent<DeviceLogoutToastProps> = defineComponent((props: DeviceLogoutToastProps) => {
  const noticeRef = asRef(props.useDeviceLogout(state => state.notices[0]))
  return () => {
    const notice = noticeRef.value
    if (!notice) return null
    return h(Toast, {
      key: notice.sequence,
      text: props.t(`logout.${notice.outcome}` as LocaleKeysOf<'remoteDevices'>, { name: notice.name }),
      onDone: () => { props.dismissDeviceNotice(notice.sequence) },
      ...(notice.outcome === 'completed' ? { tone: 'success' as const } : { icon: h(IconWarningOutlineMedium) }),
    })
  }
}, {
  name: 'DeviceLogoutToast',
  props: ['useDeviceLogout', 'dismissDeviceNotice', 't'],
}) as unknown as DefineComponent<DeviceLogoutToastProps>
