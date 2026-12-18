/** Account choice inside the model credential onboarding step. */
import { defineComponent, h, onBeforeUnmount, onMounted, watch, type DefineComponent } from 'vue'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings-models-vue/client'
import type { AccountSectionInjected } from './AccountSection.ts'
import { SignInDialog } from './SignInDialog.ts'
import { asRef } from './vue-hook.ts'

export type AccountOnboardingProps =
  PropsRuntime<'settings.models.sign-in'> & PropsLocale<'settings.account'> & InjectFace<AccountSectionInjected>

/** @param props - onboarding completion, account state and actions. @returns account dialog while signed out. */
export const AccountOnboarding: DefineComponent<AccountOnboardingProps> = defineComponent((props: AccountOnboardingProps) => {
  const accountRef = asRef(props.useAccount(value => value))
  const colorSchemeRef = asRef(props.useTheme(snapshot => snapshot.active.colorScheme))

  onMounted(() => { props.setOnboarding(true) })
  onBeforeUnmount(() => { props.setOnboarding(false) })

  watch(() => accountRef.value.view?.status, (status) => {
    if (status === 'credential-stored') props.complete()
  }, { immediate: true })

  const closeDialog = (): void => { props.showLogin(false); props.complete() }
  const signInWithApiKey = (): void => { props.showLogin(false); props.useApiKey() }

  return () => {
    const account = accountRef.value
    if (!account.view || account.view.status === 'credential-stored') return null
    return h(SignInDialog, {
      account,
      colorScheme: colorSchemeRef.value,
      start: props.start,
      cancel: props.cancel,
      t: props.t,
      close: closeDialog,
      useApiKey: signInWithApiKey,
    })
  }
}, {
  name: 'AccountOnboarding',
  props: ['complete', 'useApiKey', 'useAccount', 'useTheme', 'setOnboarding', 'showLogin', 'start', 'cancel', 't'],
}) as unknown as DefineComponent<AccountOnboardingProps>
