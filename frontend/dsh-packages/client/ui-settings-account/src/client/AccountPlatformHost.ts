/** The `shell.overlay` entry that renders the account feature's shared native Platform page. */
import { defineComponent, h, type DefineComponent } from 'vue'
import type {} from '@deepseek-ai/dsh-client-ui-layout-vue/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PlatformPageClaim } from './platform-pages.ts'
import { PlatformOverlay, type PlatformBridge } from './PlatformOverlay.ts'
import { asRef } from './vue-hook.ts'

/** Injected share of the shared Platform host. */
export interface AccountPlatformHostInjected {
  platform: PlatformBridge
  hooks: { page: HostObservable<PlatformPageClaim | null> }
  /**
   * Viewer returned: drop the live request, notifying its owner with the reason
   * the page stopped being live. Post-return reads belong to the requesting
   * surface; this host closes the page and nothing else.
   */
  closePage(this: void): void
}

/** Composed props of the shared Platform host. */
export type AccountPlatformHostProps =
  PropsRuntime<'shell.overlay'> & PropsLocale<'settings.account'> & InjectFace<AccountPlatformHostInjected>

/**
 * @param props - the native commands, the live page request, and its dismissal.
 * @returns the native Platform container, or null while no page is requested.
 */
export const AccountPlatformHost: DefineComponent<AccountPlatformHostProps> = defineComponent((props: AccountPlatformHostProps) => {
  const claimRef = asRef(props.usePage(current => current))
  return () => {
    const claim = claimRef.value
    if (claim === null) return null
    return h(PlatformOverlay, {
      bridge: props.platform,
      page: claim.page,
      backLabel: props.t('backToHarness'),
      loadingLabel: props.t('loading'),
      failureLabel: props.t('platformFailed'),
      retryLabel: props.t('platformRetry'),
      onClose: props.closePage,
    })
  }
}, {
  name: 'AccountPlatformHost',
  props: ['platform', 'usePage', 'closePage', 't'],
}) as unknown as DefineComponent<AccountPlatformHostProps>
