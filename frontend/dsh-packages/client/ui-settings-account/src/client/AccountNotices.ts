/** Account notification row above the sidebar account launcher. */
import { defineComponent, h, type DefineComponent } from 'vue'
import type { InjectFace, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { AccountSectionInjected } from './AccountSection.ts'
import type {} from './account-ui.ts'
import css from './AccountNotices.module.css'
import { asRef } from './vue-hook.ts'

/** Notice row composed by the settings shell. */
export type AccountNoticesProps = PropsRuntime<'settings.notice'>
  & PropsRenderSlots<'settings.launcher.notifications'> & InjectFace<AccountSectionInjected>

/**
 * @param props - settings navigation and account state.
 * @returns the account notification extension, active only when signed in outside onboarding.
 */
export const AccountNotices: DefineComponent<AccountNoticesProps> = defineComponent((props: AccountNoticesProps) => {
  const accountRef = asRef(props.useAccount(state => state))
  return () => {
    const account = accountRef.value
    const active = account.view?.status === 'credential-stored' && !account.desktopOnboardingVisible && !account.onboarding
    return h('div', { class: css.root }, [
      props.renderSlot('settings.launcher.notifications', {
        active,
        openAccount: () => { props.openSettings('account') },
      }),
    ])
  }
}, {
  name: 'AccountNotices',
  props: ['openSettings', 'useAccount', 'renderSlot'],
}) as unknown as DefineComponent<AccountNoticesProps>
