/** Account-owned take-over of the frame-wide quota notice for account balances. */
import { defineComponent, h, onBeforeUnmount, shallowRef, watch, type DefineComponent, type PropType } from 'vue'
import { Button, Modal, Toast, IconWarningOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, HostObservable, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { QuotaNoticeOwnerProps } from '@deepseek-ai/dsh-client-ui-chat-vue/client'
import type { AccountSnapshot } from './AccountSection.ts'
import type { PlatformPageClaim, PlatformPages } from './platform-pages.ts'
import { asRef } from './vue-hook.ts'

/** Injected share of the account route's frame-wide quota notice entry. */
export interface AccountQuotaNoticeInjected {
  /** Desktop-only: show one page in the account feature's shared native host; absent in ordinary browsers. */
  openPlatformPage?: PlatformPages['open']
  hooks: {
    account: HostObservable<AccountSnapshot>
    /** The page the shared host is showing, or null while it is closed. */
    platformPage: HostObservable<PlatformPageClaim | null>
  }
}

export type AccountQuotaNoticeProps = PropsRuntime<'shell.quota-notice'>
  & { matched: QuotaNoticeOwnerProps }
  & PropsLocale<'settings.account'>
  & InjectFace<AccountQuotaNoticeInjected>

const BalanceTopUp = defineComponent({
  name: 'BalanceTopUp',
  props: {
    t: { type: Function as PropType<AccountQuotaNoticeProps['t']>, required: true },
    dismiss: { type: Function as PropType<() => void>, required: true },
    keepOpen: { type: Function as PropType<() => () => void>, required: true },
    openPlatformPage: { type: Function as PropType<PlatformPages['open']>, required: true },
    onOpened: { type: Function as PropType<() => void>, required: true },
    onHold: { type: Function as PropType<(release: () => void) => void>, required: true },
    onPage: { type: Function as PropType<(release: (() => void) | undefined) => void>, required: true },
  },
  setup(props) {
    const topUp = (): void => {
      props.onHold(props.keepOpen())
      props.onPage(props.openPlatformPage('top-up', () => {
        props.onPage(undefined)
        props.dismiss()
      }))
      props.onOpened()
    }
    return () => h(Modal, {
      open: true,
      title: props.t('quotaTitle'),
      closeLabel: props.t('close'),
      onClose: props.dismiss,
      description: props.t('quotaDescription'),
    }, {
      footer: () => [
        h(Button, { variant: 'outline', onClick: props.dismiss }, { default: () => [props.t('cancel')] }),
        h(Button, { variant: 'primary', onClick: topUp }, { default: () => [props.t('quotaTopUp')] }),
      ],
    })
  },
})

/**
 * @param props - the claimed notice, account state, and the shared Platform page channel.
 * @returns the balance Modal, nothing while awaiting account state or a Platform page's return, or the fallback Toast.
 */
export const AccountQuotaNotice: DefineComponent<AccountQuotaNoticeProps> = defineComponent((props: AccountQuotaNoticeProps) => {
  const accountStatusRef = asRef(props.useAccount(snapshot => snapshot.view?.status))
  const accountFailedRef = asRef(props.useAccount(snapshot => snapshot.failed))
  const platformPageRef = asRef(props.usePlatformPage(current => current))
  const opened = shallowRef(false)
  let releaseHold: (() => void) | undefined
  let releasePage: (() => void) | undefined
  let previousSignedIn = accountStatusRef.value === 'credential-stored'

  const releaseClaims = () => {
    releasePage?.()
    releasePage = undefined
    releaseHold?.()
    releaseHold = undefined
  }

  onBeforeUnmount(releaseClaims)

  watch(() => accountStatusRef.value === 'credential-stored', (signedIn) => {
    if (previousSignedIn && !signedIn) {
      releaseClaims()
      props.matched.dismiss()
    }
    previousSignedIn = signedIn
  })

  return () => {
    const { dismiss, keepOpen, message } = props.matched
    const accountStatus = accountStatusRef.value
    const accountFailed = accountFailedRef.value
    const signedIn = accountStatus === 'credential-stored'
    const platformPage = platformPageRef.value

    if (accountStatus === undefined && !accountFailed && props.openPlatformPage !== undefined) return null
    if (!signedIn || props.openPlatformPage === undefined) {
      return h(Toast, { text: message, icon: h(IconWarningOutlineRegular, { size: 18 }), onDone: dismiss })
    }
    if (opened.value || platformPage !== null) return null
    return h(BalanceTopUp, {
      t: props.t,
      dismiss,
      keepOpen,
      openPlatformPage: props.openPlatformPage,
      onOpened: () => { opened.value = true },
      onHold: (r: () => void) => { releaseHold = r },
      onPage: (r: (() => void) | undefined) => { releasePage = r },
    })
  }
}, {
  name: 'AccountQuotaNotice',
  props: ['matched', 'openPlatformPage', 'useAccount', 'usePlatformPage', 't'],
}) as unknown as DefineComponent<AccountQuotaNoticeProps>
