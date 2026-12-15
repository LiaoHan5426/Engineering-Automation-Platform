/** Account settings renders safe Host state and explicit login actions. */
import { defineComponent, h, onBeforeUnmount, shallowRef, watch, type DefineComponent, type PropType } from 'vue'
import { Button, IconRightUpOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { AccountDetails, AccountView, SignInAttemptId, SignInAttemptView } from '@deepseek-ai/dsh-deepseek-account/types'
import type { PropsRuntime, PropsLocale, InjectFace, HostObservable } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PlatformPage, PlatformPages } from './platform-pages.ts'
import { formatBalance } from './formatBalance.ts'
import { AccountAvatar } from './AccountAvatar.ts'
import type { AccountAvatarSnapshot } from './account-avatar.ts'
import { authorizeUrlWithTheme } from './authorize-url.ts'
import css from './AccountSection.module.css'
import { asRef } from './vue-hook.ts'

/** Safe account snapshot shared by the settings page and launcher. */
export interface AccountSnapshot {
  /** Latest Host state, absent until the stream responds. */
  view: AccountView | undefined
  /** Sanitized profile and balance query outcomes, absent while loading. */
  details: Partial<AccountDetails> | undefined
  /** Shared picture load; absent until a profile supplies a picture or after sign-out. */
  avatar: AccountAvatarSnapshot | undefined
  /** Whether the state stream failed. */
  failed: boolean
  /** Explicitly opened account dialog outside onboarding. */
  loginVisible?: boolean
  /** Latest explicit start request failed before a Host state was available. */
  loginFailed?: boolean
  /** Model credential onboarding owns the login dialog and delays account notifications while mounted. */
  onboarding?: boolean
  /** Desktop introduction covers the workspace during loading, saving, and exit animation.
   * True on Desktop until shell.overlay reports visibility, false in browsers; Desktop layouts must render that slot.
   */
  desktopOnboardingVisible?: boolean
}

/** Host operations injected into the Cordis-free account component. */
export interface AccountSectionInjected {
  /** @param snapshot - picture attempt whose rendered image failed; superseded attempts are ignored. */
  avatarFailed: (snapshot: AccountAvatarSnapshot) => void
  /** Subscribe to live credential-expiry notifications.
   * @param listener - callback after the current credential is removed.
   * @returns listener cleanup.
   */
  subscribeSessionExpired?: (listener: () => void) => () => void
  /** Subscribe to live model sign-in guidance; the returned function removes the listener.
   * @param listener - callback for one rejected account-model request.
   * @returns listener cleanup.
   */
  subscribeModelSignInRequired?: (listener: () => void) => () => void
  /** Desktop-only: show one page in the account feature's shared native host; absent in ordinary browsers. */
  openPlatformPage?: PlatformPages['open']

  /** Account stream owned by the Host, observed through a framework hook. */
  hooks: {
    account: HostObservable<AccountSnapshot>
    theme: HostObservable<{ active: { colorScheme: 'light' | 'dark' } }>
  }
  /**
   * Retry a failed avatar, read the profile and balances, and notify account refresh extensions. The Settings launcher
   * calls it on each entry, and a page opener on return from top-up.
   * @returns after the account queries settle; image loading completes independently.
   */
  refreshAccount: () => Promise<void>
  /** Open or dismiss the login dialog. */
  showLogin: (visible: boolean) => void
  /** Claim dialog ownership for the onboarding step. */
  setOnboarding: (active: boolean) => void
  /** @returns after the login attempt is created. */
  start: () => Promise<void>
  /** @param id - attempt to cancel. @returns after cancellation or an already-admitted commit. */
  cancel: (id: SignInAttemptId) => Promise<void>
  /** @returns whether a running task currently uses the account token. */
  hasRunningAccountTasks: () => Promise<boolean>
  /** @returns after local account credentials are removed. */
  signOut: () => Promise<void>
}

/** Composed account section props. */
export type AccountSectionProps =
  PropsRuntime<'settings.section'> & PropsLocale<'settings.account'> & InjectFace<AccountSectionInjected>

function isPositiveDecimal(amount: string): boolean {
  const trimmed = amount.trim()
  if (trimmed.startsWith('-')) return false
  return /[1-9]/.test(trimmed)
}

const AttemptActions = defineComponent({
  name: 'AttemptActions',
  props: {
    attempt: { type: Object as PropType<SignInAttemptView>, required: true },
    busy: { type: Boolean, required: true },
    colorScheme: { type: String as PropType<'light' | 'dark'>, required: true },
    t: { type: Function as PropType<AccountSectionProps['t']>, required: true },
    run: { type: Function as PropType<(action: () => Promise<void>) => Promise<void>>, required: true },
    cancel: { type: Function as PropType<AccountSectionInjected['cancel']>, required: true },
  },
  setup(props) {
    return () => h('div', { class: css.actions }, [
      props.attempt.authorizeUrl && h('a', {
        class: css.linkButton,
        href: authorizeUrlWithTheme(props.attempt.authorizeUrl, props.colorScheme),
        target: '_blank',
        rel: 'noreferrer',
      }, [props.t('open')]),
      h(Button, {
        variant: 'outline',
        disabled: props.busy || props.attempt.phase === 'committing',
        onClick: () => { void props.run(() => props.cancel(props.attempt.id)) },
      }, { default: () => [props.t('cancel')] }),
    ])
  },
})

/** @param props - localized actions, account subscription, and the shared Platform page channel. @returns account settings UI. */
export const AccountSection: DefineComponent<AccountSectionProps> = defineComponent((props: AccountSectionProps) => {
  const accountRef = asRef(props.useAccount(value => value))
  const colorSchemeRef = asRef(props.useTheme(snapshot => snapshot.active.colorScheme))
  let releasePage: (() => void) | undefined
  const failed = shallowRef(false)
  const busy = shallowRef(false)

  onBeforeUnmount(() => {
    releasePage?.()
    releasePage = undefined
  })

  watch(() => accountRef.value.view?.status === 'credential-stored', (signedIn) => {
    if (signedIn) return
    releasePage?.()
    releasePage = undefined
  })

  const showPage = (open: PlatformPages['open'], page: PlatformPage) => {
    releasePage?.()
    releasePage = open(page, () => { releasePage = undefined })
  }

  const run = async (action: () => Promise<void>): Promise<void> => {
    busy.value = true
    failed.value = false
    try { await action() } catch { failed.value = true } finally { busy.value = false }
  }

  const openSignIn = (): void => { void run(props.start) }

  return () => {
    const { view: state, details, avatar, failed: streamFailed } = accountRef.value
    const colorScheme = colorSchemeRef.value
    const profile = details?.profile?.status === 'ready' ? details.profile.value : undefined
    const wallets = details?.balance?.status === 'ready' ? details.balance.value : undefined
    const bonusWallets = details?.balance?.status === 'ready'
      ? details.balance.bonusWallets.filter(wallet => isPositiveDecimal(wallet.balance)) : []
    const showBonusRow = details?.balance?.status !== 'ready' || bonusWallets.length > 0
    const attempt = state?.attempt
    const active = attempt !== null && attempt !== undefined
      && ['initializing', 'waiting-browser', 'exchanging', 'committing'].includes(attempt.phase)
    const signedIn = state?.status === 'credential-stored'

    const openUsage = (event: MouseEvent): void => {
      if (props.openPlatformPage !== undefined && signedIn) {
        event.preventDefault()
        showPage(props.openPlatformPage, 'usage')
      }
    }

    const platformLink = (label: string, className: string | undefined) =>
      h('a', {
        class: className,
        href: state?.links.usageUrl,
        'aria-disabled': state === undefined || undefined,
        target: '_blank',
        rel: 'noreferrer',
        onClick: openUsage,
      }, [label])

    const status = failed.value || streamFailed || attempt?.phase === 'failed' ? props.t('failed')
      : attempt?.phase === 'expired' ? props.t('expired')
        : active ? props.t(attempt.phase === 'initializing' ? 'initializing' : attempt.phase === 'waiting-browser' ? 'waiting' : 'completing')
          : signedIn ? profile?.contact ?? props.t(details?.profile === undefined ? 'loading' : 'profileUnavailable') : props.t('signInDescription')

    if (!signedIn && !active) {
      return h('section', { class: css.signedOut, 'aria-label': props.t('nav') }, [
        h('div', { class: css.signedOutContent }, [
          h('div', { class: css.signedOutCopy }, [
            h('span', { class: css.signedOutTitle }, [props.t('settingsSignedOutTitle')]),
            h('span', { class: css.signedOutDescription, role: 'status' }, [
              failed.value || streamFailed ? props.t('failed') : props.t('settingsSignedOutDescription'),
            ]),
          ]),
          h(Button, {
            variant: 'primary',
            className: css.signInButton ?? '',
            disabled: busy.value || state === undefined,
            onClick: openSignIn,
          }, { default: () => [props.t('signIn')] }),
        ]),
      ])
    }

    return h('section', { class: css.section, 'aria-label': props.t('nav') }, [
      h('div', { class: css.card }, [
        h('div', { class: css.identity }, [
          h('span', { class: css.avatar, 'data-avatar-status': signedIn ? avatar?.status : undefined }, [
            h(AccountAvatar, { avatar: signedIn ? avatar : undefined, avatarFailed: props.avatarFailed }),
          ]),
          h('div', { class: css.identityCopy }, [
            h('span', { class: css.name }, [signedIn ? profile?.name ?? props.t('signedIn') : props.t('signedOut')]),
            h('span', { class: css.status, role: 'status' }, [status]),
          ]),
        ]),
        signedIn && state !== undefined && h('a', {
          class: css.accountInfo,
          href: new URL('/', state.links.usageUrl).href,
          target: '_blank',
          rel: 'noopener noreferrer',
        }, [
          props.t('accountInfo'),
          h(IconRightUpOutlineRegular, { size: 12 }),
        ]),
      ]),
      active && attempt && h(AttemptActions, {
        attempt,
        busy: busy.value,
        colorScheme,
        t: props.t,
        run,
        cancel: props.cancel,
      }),
      h('div', { class: css.balanceCard }, [
        h('div', { class: css.row }, [
          h('span', null, [props.t('balance')]),
          signedIn && wallets !== undefined && wallets.length > 0
            ? h('span', { class: css.amount }, wallets.map(wallet =>
              h('span', { key: wallet.currency }, [formatBalance(wallet.balance, wallet.currency === 'CNY' ? '¥' : '$')])))
            : !signedIn || details?.balance === undefined
              ? h('span', { class: css.unavailable }, [props.t(!signedIn ? 'balanceSignedOut' : 'loading')])
              : platformLink(props.t('balanceUnavailable'), css.unavailableLink),
        ]),
        showBonusRow && signedIn && [
          h('div', { class: css.divider }),
          h('div', { class: css.row }, [
            h('span', null, [props.t('bonusBalance')]),
            h('span', { class: css.bonusValue }, [
              bonusWallets.length > 0
                ? h('span', { class: css.amount }, bonusWallets.map(wallet =>
                  h('span', { key: wallet.currency }, [formatBalance(wallet.balance, wallet.currency === 'CNY' ? '¥' : '$')])))
                : details?.balance === undefined
                  ? h('span', { class: css.unavailable }, [props.t('loading')])
                  : platformLink(props.t('balanceUnavailable'), css.unavailableLink),
            ]),
          ]),
        ],
        h('div', { class: css.divider }),
        h('div', { class: css.row }, [
          h('span', { class: css.secondary }, [props.t('more')]),
          h('div', { class: css.links }, [
            platformLink(props.t('usage'), css.linkButton),
            h('a', {
              class: `${css.linkButton} ${css.primary}`,
              href: state?.links.topUpUrl,
              'aria-disabled': state === undefined || undefined,
              target: '_blank',
              rel: 'noreferrer',
              onClick: (event: MouseEvent) => {
                if (props.openPlatformPage !== undefined && signedIn) {
                  event.preventDefault()
                  showPage(props.openPlatformPage, 'top-up')
                }
              },
            }, [props.t('topUp')]),
          ]),
        ]),
      ]),
    ])
  }
}, {
  name: 'AccountSection',
  props: ['t', 'close', 'useAccount', 'useTheme', 'start', 'cancel', 'openPlatformPage', 'avatarFailed'],
}) as unknown as DefineComponent<AccountSectionProps>
