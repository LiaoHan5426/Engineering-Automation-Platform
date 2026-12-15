/** The authenticated device directory and its device-specific sign-out confirmations. */
import {
  computed, defineComponent, h, shallowRef, useId, watch,
  type ComponentPublicInstance, type DefineComponent, type PropType, type ShallowRef,
} from 'vue'
import {
  Button, IconGlobeOutlineRegular, isBehindModal, Modal,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { LocaleSnapshot } from '@deepseek-ai/dsh-client-locale/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { DeviceInfo } from '@deepseek-ai/dsh-device-hub/types'
import type {} from '@deepseek-ai/dsh-device-hub/client'
import type { DeviceOperationsFace } from './device-operations.ts'
import type {} from './device-locales.ts'
import type { RemoteConnectionExtensionProps } from './slots.ts'
import css from './DeviceSection.module.css'
import panel from './RemoteConnectionSection.module.css'
import { asRef } from './vue-hook.ts'

type Copy = PropsLocale<'remoteDevices'>
export type DeviceSectionProps = Copy & Pick<RemoteConnectionExtensionProps, 'useResource' | 'close'>
  & Pick<InjectFace<DeviceOperationsFace>, 'useDeviceLogout' | 'logoutDevice'>
  & InjectFace<{ hooks: { locale: ObservableSnapshot<LocaleSnapshot> } }>

const platforms = new Map([
  ['macos', 'macOS'], ['ios', 'iOS'], ['android', 'Android'], ['windows', 'Windows'], ['linux', 'Linux'], ['chromeos', 'Chrome OS'],
])

function identity(device: DeviceInfo, t: Copy['t']) {
  const { model, browser } = device
  const platform = device.platform && (platforms.get(device.platform) ?? device.platform)
  const kind = t(device.kind === 'phone' || device.kind === 'browser' || device.kind === 'desktop' ? device.kind : 'unknownDevice')
  if (model !== undefined) return model
  if (browser && platform) return t('browserOnPlatform', { browser: browser.name, platform })
  if (browser) return browser.name
  if (platform) return t('kindOnPlatform', { kind, platform })
  return kind
}

function presenceOf(states: DeviceInfo['states']) {
  const [admission] = states
  if (states.length === 1 && admission?.source === 'dsh/admission') {
    if (admission.status === 'pending') return 'pairing'
    if (admission.status === 'preparing') return 'waitingForConnection'
  }
  if (states.some(state => state.source === 'dsh/gateway' && state.status === 'live')) return 'live'
  return states.length > 0 && states.every(state => state.source === 'dsh/gateway' && state.status === 'disconnected')
    ? 'disconnected' : 'unknownPresence'
}

function preventRepeat(event: KeyboardEvent) {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
}

const DeviceRow = defineComponent({
  name: 'DeviceRow',
  props: {
    device: { type: Object as PropType<DeviceInfo>, required: true },
    current: { type: Boolean, required: true },
    heading: { type: Object as PropType<ShallowRef<HTMLHeadingElement | null>>, required: true },
    canLogout: { type: Boolean, required: true },
    pending: { type: Boolean, required: true },
    date: { type: Object as PropType<Intl.DateTimeFormat>, required: true },
    logoutDevice: { type: Function as PropType<DeviceSectionProps['logoutDevice']>, required: true },
    t: { type: Function as PropType<Copy['t']>, required: true },
  },
  setup(props) {
    const id = useId()
    const row = shallowRef<HTMLLIElement | null>(null)
    const button = shallowRef<HTMLButtonElement | null>(null)
    const confirming = shallowRef(false)

    const bindRow = (item: Element | ComponentPublicInstance | null) => {
      const li = item instanceof HTMLLIElement ? item : null
      const previous = row.value
      row.value = li
      // The ref detaches before DOM removal, while the row can still own focus.
      if (li !== null || !previous?.contains(previous.ownerDocument.activeElement)) return
      const fallback = props.heading.value
      if (fallback?.isConnected && !isBehindModal(fallback)) fallback.focus()
    }

    const showConfirmation = () => { confirming.value = true }
    const closeConfirmation = () => { confirming.value = false }
    const confirmLogout = () => {
      const name = identity(props.device, props.t)
      confirming.value = false
      void props.logoutDevice(props.device.id, name)
    }

    watch(confirming, (isConfirming, _prev, onCleanup) => {
      if (!isConfirming) return
      const trigger = button.value
      const item = row.value
      onCleanup(() => {
        if (trigger?.isConnected && !trigger.disabled) return
        const fallback = item?.isConnected ? item : props.heading.value
        if (fallback && !isBehindModal(fallback)) fallback.focus()
      })
    }, { flush: 'post' })

    watch(() => props.pending, (isPending) => {
      if (!isPending && row.value === document.activeElement) button.value?.focus({ preventScroll: true })
    }, { flush: 'post' })

    return () => {
      const name = identity(props.device, props.t)
      const presence = presenceOf(props.device.states)
      const canLogout = props.canLogout && presence !== 'pairing'
      const login = props.device.lastLoginAt === undefined ? null : new Date(props.device.lastLoginAt)
      if (confirming.value && !canLogout) confirming.value = false
      return h('li', {
        class: css.row,
        tabindex: -1,
        ref: bindRow,
        'aria-labelledby': id,
        'aria-describedby': `${id}-presence`,
      }, [
        h('div', { class: css.details }, [
          h(IconGlobeOutlineRegular, { size: 16, 'aria-hidden': 'true', className: css.icon ?? '' }),
          h('div', { class: css.text }, [
            h('div', { class: css.titleLine }, [
              h('span', { class: css.name, id }, [name]),
              h('span', { id: `${id}-presence`, class: css.presence, 'data-live': presence === 'live' || undefined }, [props.t(presence)]),
              props.current && h('span', { class: css.current }, [props.t('current')]),
            ]),
          ]),
        ]),
        canLogout && h(Button, {
          size: 'sm',
          variant: 'outline',
          elementRef: (el: HTMLButtonElement | null) => { button.value = el },
          className: css.action ?? '',
          'aria-label': props.t('actionFor', { action: props.t('logout'), name }),
          'aria-describedby': `${id}-presence`,
          disabled: props.pending,
          'aria-busy': props.pending || undefined,
          onKeydown: preventRepeat,
          onClick: showConfirmation,
        }, { default: () => [props.t('logout')] }),
        login && Number.isFinite(login.getTime()) && h('dl', { class: css.record }, [
          h('dt', null, [props.t('recent')]),
          h('dd', null, [h('time', { dateTime: login.toISOString() }, [props.date.format(login)])]),
        ]),
        confirming.value && h(Modal, {
          open: true,
          title: props.t('confirm.logout', { name }),
          closeLabel: props.t('close'),
          backdropBlur: false,
          className: css.dialog ?? '',
          onKeyDownCapture: preventRepeat,
          onClose: closeConfirmation,
        }, {
          default: () => [h('p', { id: `${id}-impact`, class: panel.description }, [props.t('impact.logout')])],
          footer: () => [
            h(Button, {
              variant: 'outline',
              'data-modal-autofocus': true,
              'aria-describedby': `${id}-impact`,
              onClick: closeConfirmation,
            }, { default: () => [props.t('cancel')] }),
            h(Button, {
              variant: 'primary',
              className: css.danger ?? '',
              disabled: props.pending,
              onClick: confirmLogout,
            }, { default: () => [props.t('logout')] }),
          ],
        }),
      ])
    }
  },
})

/**
 * Show device information, connection state and available sign-out actions in Remote connection settings.
 * @param props - Directory reader, device operations and active locale supplied by the client.
 * @returns The device list, loading indicator, or directory read error.
 */
export const DeviceSection: DefineComponent<DeviceSectionProps> = defineComponent((props: DeviceSectionProps) => {
  const title = useId()
  const order = useId()
  const retry = shallowRef(0)
  const resourceUri = computed(() => `dsh-resource://device-hub/devices?retry=${String(retry.value)}`)
  const directoryRef = asRef(props.useResource<'device-hub'>(resourceUri as unknown as string))
  const availableRef = asRef(props.useDeviceLogout(state => state.available))
  const pendingRef = asRef(props.useDeviceLogout(state => state.pending))
  const localeRef = asRef(props.useLocale(state => state.active))
  const dateRef = computed(() => new Intl.DateTimeFormat(localeRef.value, {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }))
  const heading = shallowRef<HTMLHeadingElement | null>(null)
  const section = shallowRef<HTMLElement | null>(null)
  let retryFocus = false
  const reloadDevices = () => {
    retryFocus = true
    heading.value?.focus()
    retry.value += 1
  }

  watch(() => directoryRef.value.status, (status) => {
    if (!retryFocus || status === 'loading') return
    if (heading.value === document.activeElement) {
      const target = section.value?.querySelector<HTMLElement>('button:enabled') ?? section.value?.querySelector<HTMLElement>('li[tabindex]')
      target?.focus()
    }
    retryFocus = false
  }, { flush: 'post' })

  return () => {
    const directory = directoryRef.value
    const list = directory.status === 'live' ? directory.value : undefined
    const currentId = list?.currentDeviceId
    const devices = list?.devices.toSorted((a: DeviceInfo, b: DeviceInfo) =>
      Number(b.id === currentId) - Number(a.id === currentId) ||
      (b.lastLoginAt ?? -Infinity) - (a.lastLoginAt ?? -Infinity))
    if (devices?.length === 0) return null
    const available = availableRef.value
    const pending = pendingRef.value
    const date = dateRef.value
    return h('section', { ref: section, class: `${panel.section} ${css.section}`, 'aria-labelledby': title }, [
      h('h3', { ref: heading, id: title, class: panel.methodTitle, tabindex: -1 }, [props.t('title')]),
      directory.status === 'loading' && h('div', {
        role: 'status', 'aria-label': props.t('loading'), 'aria-busy': 'true', class: `${panel.cardSurface} ${css.collection}`,
      }, [
        h('div', { class: css.skeleton, 'aria-hidden': 'true' }, [h('i'), h('i'), h('i')]),
      ]),
      (directory.status === 'failed' || directory.status === 'none') && h('div', { class: `${panel.cardSurface} ${css.state}` }, [
        h('p', { class: panel.description, role: 'alert' }, [props.t('loadFailed')]),
        h(Button, { size: 'sm', variant: 'outline', className: css.reload ?? '', onClick: reloadDevices }, { default: () => [props.t('reload')] }),
      ]),
      devices && h('div', { class: `${panel.cardSurface} ${css.collection}` }, [
        h('p', { class: css.visuallyHidden, id: order }, [props.t('order')]),
        h('ul', { ...(list?.hostId !== undefined ? { key: list.hostId } : {}), class: css.list, role: 'list', 'aria-label': props.t('list'), 'aria-describedby': order },
          devices.map((device: DeviceInfo) => h(DeviceRow, {
            key: device.id,
            device,
            current: device.id === currentId,
            canLogout: available && currentId != null && currentId !== device.id,
            pending: pending.has(device.id),
            heading,
            t: props.t,
            date,
            logoutDevice: props.logoutDevice,
          }))),
      ]),
    ])
  }
}, {
  name: 'DeviceSection',
  props: ['close', 'useResource', 'useDeviceLogout', 'logoutDevice', 'useLocale', 't'],
}) as unknown as DefineComponent<DeviceSectionProps>
