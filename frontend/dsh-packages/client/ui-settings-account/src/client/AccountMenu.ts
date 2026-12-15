/** Sidebar account launcher and locally authoritative sign-out action. */
import { defineComponent, h, normalizeClass, shallowRef, watch, type DefineComponent } from 'vue'
import {
  Toast, Menu, IconEllipsisOutlineMedium, IconSettingsOutlineRegular, IconUserOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { AccountSectionInjected } from './AccountSection.ts'
import { SignOutDialog } from './SignOutDialog.ts'
import { SignInDialog } from './SignInDialog.ts'
import { LogoutIcon } from './LogoutIcon.ts'
import { AccountAvatar } from './AccountAvatar.ts'
import type {} from './account-ui.ts'
import css from './AccountMenu.module.css'
import { asRef } from './vue-hook.ts'

/** Account launcher composed by the settings shell. */
export type AccountMenuProps = PropsRuntime<'settings.launcher'> & PropsLocale<'settings.account'> & InjectFace<AccountSectionInjected>

/** The signed-in label stays empty while the profile loads.
 * @param props - sidebar geometry, settings navigation and account operations.
 * @returns account menu launcher.
 */
export const AccountMenu: DefineComponent<AccountMenuProps> = defineComponent((props: AccountMenuProps) => {
  // The launcher outlives the panel, so a false-to-true edge is one Settings entry:
  // re-renders, section switches and tab switches inside one open must not read again.
  let settingsWasOpen = false
  watch(() => [props.refreshAccount, props.settingsOpen] as const, ([refreshAccount, settingsOpen]) => {
    if (settingsOpen && !settingsWasOpen) void refreshAccount()
    settingsWasOpen = settingsOpen
  }, { immediate: true, flush: 'post' })

  const accountRef = asRef(props.useAccount(state => state))
  const colorSchemeRef = asRef(props.useTheme(snapshot => snapshot.active.colorScheme))
  const signInNotice = shallowRef(0)
  watch(() => props.subscribeModelSignInRequired, (subscribe, _prev, onCleanup) => {
    const dispose = subscribe?.(() => { signInNotice.value += 1 })
    if (typeof dispose === 'function') onCleanup(dispose)
  }, { immediate: true, flush: 'post' })

  const expiryNotice = shallowRef(false)
  watch(() => props.subscribeSessionExpired, (subscribe, _prev, onCleanup) => {
    const dispose = subscribe?.(() => { expiryNotice.value = true })
    if (typeof dispose === 'function') onCleanup(dispose)
  }, { immediate: true, flush: 'post' })

  const open = shallowRef(false)
  const trigger = shallowRef<HTMLButtonElement | null>(null)
  const busy = shallowRef(false)
  const signOutImpact = shallowRef<boolean | 'unknown' | undefined>(undefined)

  const requestSignOut = async (): Promise<void> => {
    busy.value = true
    try { signOutImpact.value = await props.hasRunningAccountTasks(); open.value = false }
    catch (_error) { signOutImpact.value = 'unknown'; open.value = false }
    finally { busy.value = false }
  }
  const beginSignIn = (): void => { open.value = false; void props.start().catch(() => undefined) }
  const closeMenu = (): void => { open.value = false }
  const selectMenuItem = (id: string): void => {
    if (id === 'settings') { open.value = false; trigger.value?.focus(); props.openSettings() }
    else if (id === 'signin') beginSignIn()
    else void requestSignOut()
  }
  const dismissSignInNotice = (): void => { signInNotice.value = 0 }
  const dismissExpiryNotice = (): void => { expiryNotice.value = false }
  const closeSignIn = (): void => { props.showLogin(false) }
  const signInWithApiKey = (): void => { props.showLogin(false); props.openOnboarding('deepseek-official') }
  const closeSignOut = (): void => { signOutImpact.value = undefined }

  return () => {
    const account = accountRef.value
    const colorScheme = colorSchemeRef.value
    const signedIn = account.view?.status === 'credential-stored'
    const profile = account.details?.profile
    const label = profile === undefined ? null : profile.status === 'ready'
      ? profile.value.name ?? profile.value.contact ?? props.t('signedIn') : props.t('signedIn')

    return h('div', { class: css.root, 'data-inset': signedIn && props.wide }, [
      signInNotice.value > 0 && h(Toast, { key: signInNotice.value, text: props.t('modelSignInRequired'), onDone: dismissSignInNotice }),
      expiryNotice.value && h(Toast, { text: props.t('sessionExpired'), onDone: dismissExpiryNotice }),
      h(Menu, {
        open: open.value,
        side: 'top',
        portal: true,
        autoFocus: true,
        className: normalizeClass(css.anchor),
        listClassName: normalizeClass(signedIn ? undefined : css.signedOutMenu),
        items: [
          {
            id: 'settings',
            label: props.t('settings'),
            icon: h(IconSettingsOutlineRegular, { size: 14 }),
            ...(props.settingsShortcut === undefined ? {} : { shortcut: props.settingsShortcut }),
          },
          ...(signedIn
            ? [{ id: 'signout', label: props.t('signOut'), icon: h(LogoutIcon), disabled: busy.value }]
            : [{ id: 'signin', label: props.t('signIn'), icon: h(IconUserOutlineRegular, { size: 14 }) }]),
        ],
        onClose: closeMenu,
        onSelect: selectMenuItem,
      }, {
        anchor: () => h('button', {
          ref: trigger,
          type: 'button',
          class: css.trigger,
          'data-collapsed': !props.wide,
          'data-signed-out': !signedIn,
          'aria-label': props.t('menu'),
          'aria-haspopup': 'menu',
          'aria-expanded': open.value,
          onClick: () => { open.value = !open.value },
        }, [
          signedIn
            ? h('span', { class: css.avatar, 'data-avatar-status': account.avatar?.status }, [
              h(AccountAvatar, { avatar: account.avatar, avatarFailed: props.avatarFailed }),
            ])
            : h(IconEllipsisOutlineMedium, { size: 14 }),
          props.wide && h('span', { class: css.label }, [signedIn ? label : props.t('more')]),
        ]),
      }),
      account.loginVisible && !account.onboarding && h(SignInDialog, {
        account,
        colorScheme,
        start: props.start,
        cancel: props.cancel,
        t: props.t,
        close: closeSignIn,
        useApiKey: signInWithApiKey,
      }),
      signedIn && signOutImpact.value !== undefined && h(SignOutDialog, {
        running: signOutImpact.value,
        signOut: props.signOut,
        close: closeSignOut,
        t: props.t,
      }),
    ])
  }
}, {
  name: 'AccountMenu',
  props: [
    'subscribeSessionExpired', 'subscribeModelSignInRequired', 'wide', 'settingsShortcut',
    'openSettings', 'openOnboarding', 'settingsOpen', 'useAccount', 'useTheme',
    'signOut', 'hasRunningAccountTasks', 'refreshAccount', 'showLogin',
    'start', 'cancel', 'avatarFailed', 't',
  ],
}) as unknown as DefineComponent<AccountMenuProps>
