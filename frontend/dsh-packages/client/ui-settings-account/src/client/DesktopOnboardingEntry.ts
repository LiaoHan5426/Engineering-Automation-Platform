/** Framework-hook projection into the desktop introduction's pure view. */
import { defineComponent, h, shallowRef, Teleport, watch, type DefineComponent } from 'vue'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout-vue/client'
import type {} from '@deepseek-ai/dsh-client-ui-responsive/client'
import type { AccountSnapshot } from './AccountSection.ts'
import type { DesktopOnboardingProps, DesktopOnboardingState } from './onboarding-contract.ts'
import { OnboardingSurface } from './OnboardingSurface.ts'
import { DesktopOnboarding } from './DesktopOnboarding.ts'
import css from './DesktopOnboarding.module.css'
import { asRef } from './vue-hook.ts'

/** Observable sources and actions supplied by the account plugin's apply closure. */
export interface DesktopOnboardingInjected
  extends Omit<DesktopOnboardingProps, 'state' | 'account' | 't' | 'exiting' | 'locale' | 'colorScheme' | 'reducedMotion'> {
  /** Publish whether onboarding covers the workspace. @param visible - includes loading, saving, and exit animation. */
  setVisible: (visible: boolean) => void
  hooks: {
    onboarding: HostObservable<DesktopOnboardingState>
    account: HostObservable<AccountSnapshot>
  }
}

export type DesktopOnboardingEntryProps =
  PropsRuntime<'shell.overlay'> & PropsLocale<'settings.account'> & InjectFace<DesktopOnboardingInjected>

/**
 * Read shared state through framework hooks; sessions do not control activation.
 * @param props - shell overlay bindings and account-owned actions.
 * @returns the unfinished flow, retained briefly after successful completion unless motion is reduced.
 */
export const DesktopOnboardingEntry: DefineComponent<DesktopOnboardingEntryProps> = defineComponent((props: DesktopOnboardingEntryProps) => {
  const colorSchemeRef = asRef(props.useTheme(snapshot => snapshot.active.colorScheme))
  const reducedMotionRef = asRef(props.useMediaQuery('(prefers-reduced-motion: reduce)'))
  const stateRef = asRef(props.useOnboarding(value => value))
  const accountRef = asRef(props.useAccount(value => value))

  watch(() => stateRef.value.visible, (visible, _prev, onCleanup) => {
    if (!visible) return
    const bridge = (globalThis as typeof globalThis & {
      dshOnboarding?: { setActive(active: boolean): void }
    }).dshOnboarding
    bridge?.setActive(true)
    onCleanup(() => { bridge?.setActive(false) })
  }, { immediate: true, flush: 'post' })

  const lastVisible = shallowRef<DesktopOnboardingState | null>(stateRef.value.visible ? stateRef.value : null)

  const getStatus = () => {
    const state = stateRef.value
    const account = accountRef.value
    const reducedMotion = reducedMotionRef.value
    const done = !state.visible && state.progress.step === 'done' && account.view?.status === 'credential-stored'
    const pendingCompletion = done && state.status === 'saving'
    const completed = done && state.status === 'ready'
    const exiting = completed && lastVisible.value !== null && !reducedMotion
    return { state, account, reducedMotion, pendingCompletion, completed, exiting }
  }

  watch(() => {
    const { state, completed, pendingCompletion } = getStatus()
    return [state, completed, pendingCompletion] as const
  }, ([state, completed, pendingCompletion]) => {
    if (state.visible) lastVisible.value = state
    else if (!completed && !pendingCompletion) lastVisible.value = null
  }, { immediate: true, flush: 'post' })

  watch(() => getStatus().exiting, (exiting, _prev, onCleanup) => {
    if (!exiting) return
    const timer = window.setTimeout(() => { lastVisible.value = null }, 180)
    onCleanup(() => { window.clearTimeout(timer) })
  }, { immediate: true, flush: 'post' })

  watch(() => {
    const { state, exiting, pendingCompletion } = getStatus()
    const displayed = state.visible ? state : exiting || pendingCompletion ? lastVisible.value : null
    return displayed !== null || state.status === 'loading'
  }, (visible) => {
    props.setVisible(visible)
  }, { immediate: true, flush: 'post' })

  return () => {
    const { state, account, reducedMotion, pendingCompletion, exiting } = getStatus()
    const displayed = state.visible ? state : exiting || pendingCompletion ? lastVisible.value : null
    const visible = displayed !== null || state.status === 'loading'
    if (!visible) return null
    const locale = props.t('onboardingArtworkLocale')
    const colorScheme = colorSchemeRef.value
    const child = displayed === null
      ? h(OnboardingSurface, null, { default: () => [h('div', { class: css.loading, role: 'status' }, [props.t('onboardingLoading')])] })
      : h(DesktopOnboarding, {
        openPlatformPage: props.openPlatformPage,
        update: props.update,
        complete: props.complete,
        retry: props.retry,
        track: props.track,
        t: props.t,
        locale,
        colorScheme,
        state: pendingCompletion ? { ...displayed, status: 'saving' } : displayed,
        account,
        exiting,
        reducedMotion,
      })
    return h(Teleport, { to: document.body }, [child])
  }
}, {
  name: 'DesktopOnboardingEntry',
  props: [
    'useOnboarding', 'useAccount', 'useMediaQuery', 'useTheme',
    'setVisible', 'openPlatformPage', 'update', 'complete', 'retry', 'track', 't',
  ],
}) as unknown as DefineComponent<DesktopOnboardingEntryProps>
