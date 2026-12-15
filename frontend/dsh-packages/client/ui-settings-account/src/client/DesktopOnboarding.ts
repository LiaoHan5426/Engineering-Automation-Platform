/** Coordinates onboarding navigation, transitions and the shared native recharge page. */
import type { ProductEventMap } from '@deepseek-ai/dsh-client-product-analytics/client'
import { defineComponent, h, onBeforeUnmount, shallowRef, watch, type PropType } from 'vue'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { OnboardingProcess, OnboardingPurpose } from '../onboarding-settings.ts'
import { hasOnboardingCredit } from './onboarding-balance.ts'
import { OnboardingSurface } from './OnboardingSurface.ts'
import type { DesktopOnboardingProps } from './onboarding-contract.ts'
import { OnboardingWelcomeStep } from './OnboardingWelcomeStep.ts'
import { OnboardingCreditStep } from './OnboardingCreditStep.ts'
import { OnboardingPurposeStep } from './OnboardingPurposeStep.ts'
import { OnboardingProcessStep } from './OnboardingProcessStep.ts'
import { OnboardingConfirmation, type OnboardingConfirmationKind } from './OnboardingConfirmation.ts'
import backIcon from './assets/onboarding-back.svg'
import css from './DesktopOnboarding.module.css'

const onboardingPages = {
  welcome: 'onboarding_welcome',
  credit: 'onboarding_recharge',
  purpose: 'onboarding_use_case',
  process: 'onboarding_process',
  done: undefined,
} as const

/**
 * @param props - durable choices, account state, localized copy and the shared recharge page channel.
 * @returns the active first-run page.
 */
export const DesktopOnboarding = defineComponent({
  name: 'DesktopOnboarding',
  props: {
    state: { type: Object as PropType<DesktopOnboardingProps['state']>, required: true },
    account: { type: Object as PropType<DesktopOnboardingProps['account']>, required: true },
    openPlatformPage: { type: Function as PropType<DesktopOnboardingProps['openPlatformPage']>, default: undefined },
    update: { type: Function as PropType<DesktopOnboardingProps['update']>, required: true },
    complete: { type: Function as PropType<DesktopOnboardingProps['complete']>, required: true },
    retry: { type: Function as PropType<DesktopOnboardingProps['retry']>, required: true },
    t: { type: Function as PropType<DesktopOnboardingProps['t']>, required: true },
    locale: { type: String, required: true },
    colorScheme: { type: String as PropType<'light' | 'dark'>, required: true },
    track: { type: Function as PropType<DesktopOnboardingProps['track']>, default: undefined },
    exiting: { type: Boolean, default: false },
    reducedMotion: { type: Boolean, required: true },
  },
  setup(props) {
    const dialog = shallowRef<OnboardingConfirmationKind | null>(null)
    const heading = shallowRef<HTMLHeadingElement | null>(null)
    const page = shallowRef<HTMLElement | null>(null)
    let releaseRecharge: (() => void) | undefined
    onBeforeUnmount(() => {
      releaseRecharge?.()
      releaseRecharge = undefined
    })

    const step = shallowRef(props.state.progress.step)

    watch(() => [props.state.progress.step, step.value, props.state.visible] as const, ([targetStep, currentStep, visible], _prev, onCleanup) => {
      if (currentStep === targetStep) return
      const element = page.value
      if (!visible || element?.animate === undefined || props.reducedMotion) {
        step.value = targetStep
        return
      }
      const animation = element.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 40, fill: 'forwards', easing: 'ease-out' })
      void animation.finished.then(() => { step.value = targetStep }, (_error: unknown) => {
        // A newer step or unmount cancels this visual transition.
      })
      onCleanup(() => { animation.cancel() })
    }, { flush: 'post' })

    watch(step, () => { heading.value?.focus() }, { flush: 'post' })

    let shownPage: string | null = null
    watch(() => [props.state.visible, props.state.status, step.value, props.exiting, props.track] as const, ([visible, status, currentStep, exiting, track]) => {
      const pageName = onboardingPages[currentStep]
      if (!visible || pageName === undefined || exiting) {
        shownPage = null
        return
      }
      if (status === 'loading') return
      if (shownPage === pageName) return
      shownPage = pageName
      track?.('onboarding_page_view', { page_name: pageName })
    }, { immediate: true, flush: 'post' })

    let shownPopup: string | null = null
    watch(() => [dialog.value, props.track, props.state.visible, props.state.status, step.value] as const, ([currentDialog, track, visible, status, currentStep]) => {
      if (currentDialog === null || !visible || status === 'loading' || currentStep === 'done') {
        shownPopup = null
        return
      }
      if (shownPopup === currentDialog) return
      shownPopup = currentDialog
      track?.('onboarding_popup_view', { popup_name: currentDialog === 'skip' ? 'skip_setting' : 'skip_charge' })
    }, { immediate: true, flush: 'post' })

    const go = (next: 'welcome' | 'credit' | 'purpose' | 'process'): void => { void props.update({ step: next }) }
    const recharge = (): void => {
      dialog.value = null
      releaseRecharge?.()
      releaseRecharge = props.openPlatformPage?.('top-up', () => { releaseRecharge = undefined })
    }
    const popupClick = (button_name: ProductEventMap['onboarding_popup_click']['button_name']) => {
      props.track?.('onboarding_popup_click', { popup_name: dialog.value === 'skip' ? 'skip_setting' : 'skip_charge', button_name })
    }
    const onPurposeSelect = (purpose: OnboardingPurpose | null): void => { void props.update({ purpose }) }
    const onProcessSelect = (process: OnboardingProcess): void => { void props.update({ process }) }
    const onRetry = (): void => { void props.retry() }
    const popupClose = (): void => { popupClick('close'); dialog.value = null }
    const popupContinueSetup = (): void => { popupClick('setting'); dialog.value = null }
    const popupContinue = (): void => {
      popupClick('know')
      dialog.value = null
      go('purpose')
    }
    const popupRecharge = (): void => { popupClick('charge'); recharge() }
    const popupSkip = (): void => {
      popupClick(dialog.value === 'skip' ? 'enter' : 'know')
      void props.complete('skipped').then(() => { dialog.value = null })
    }

    return () => {
      const progress = props.state.progress
      const currentStep = step.value
      const targetStep = progress.step
      const busy = props.state.status === 'loading' || props.state.status === 'saving' || props.exiting || currentStep !== targetStep
      const pageName = onboardingPages[currentStep]
      const canRecharge = props.openPlatformPage !== undefined

      const click = (button_name: ProductEventMap['onboarding_page_click']['button_name']): void => {
        if (pageName === undefined) return
        const selected_content = currentStep === 'purpose' && progress.purpose !== null
          ? ({ office: 'office', development: 'code', both: 'code_office' } as const)[progress.purpose]
          : currentStep === 'process' && progress.process !== null
            ? ({ compact: 'focus_result', standard: 'key_detail', detailed: 'full_process' } as const)[progress.process]
            : undefined
        props.track?.('onboarding_page_click', {
          page_name: pageName,
          button_name,
          ...(selected_content === undefined ? {} : { selected_content }),
        })
      }

      const later = (): void => {
        const balance = props.account.details?.balance
        if (balance?.status === 'ready' && !hasOnboardingCredit(balance)) dialog.value = 'credit'
        else go('purpose')
      }
      const purposeNext = (): void => {
        if (progress.purpose === 'office') void props.complete('completed')
        else go('process')
      }
      const startOnboarding = (): void => { click('next'); go('credit') }
      const continueFromCredit = (): void => { click('continue'); go('purpose') }
      const rechargeCredit = (): void => { click('charge'); recharge() }
      const laterCredit = (): void => { click('later'); later() }
      const continueFromPurpose = (): void => { click('next'); purposeNext() }
      const finishFromProcess = (): void => { click('next'); void props.complete('completed') }

      if (props.state.visible && props.state.status === 'loading') {
        return h(OnboardingSurface, null, {
          default: () => [h('div', { class: css.loading, role: 'status' }, [props.t('onboardingLoading')])],
        })
      }
      if (!props.state.visible || pageName === undefined) return null

      return [
        h(OnboardingSurface, { exiting: props.exiting }, {
          default: () => [
            h('section', {
              key: currentStep,
              ref: page,
              class: `${css.page} ${dialog.value !== null ? css.blurred : ''}`,
              'data-desktop-onboarding': currentStep,
              lang: props.locale,
              'aria-labelledby': 'desktop-onboarding-title',
              'aria-busy': busy,
            }, [
              currentStep === 'welcome' && h(OnboardingWelcomeStep, {
                t: props.t, locale: props.locale, colorScheme: props.colorScheme, heading, busy, onStart: startOnboarding,
              }),
              currentStep === 'credit' && h(OnboardingCreditStep, {
                t: props.t,
                locale: props.locale,
                colorScheme: props.colorScheme,
                heading,
                busy,
                funded: props.state.creditFunded,
                canRecharge,
                onContinue: continueFromCredit,
                onRecharge: rechargeCredit,
                onLater: laterCredit,
              }),
              currentStep === 'purpose' && h(OnboardingPurposeStep, {
                t: props.t, heading, busy, purpose: progress.purpose, onSelect: onPurposeSelect, onContinue: continueFromPurpose,
              }),
              currentStep === 'process' && h(OnboardingProcessStep, {
                t: props.t, heading, busy, process: progress.process, onSelect: onProcessSelect, onComplete: finishFromProcess,
              }),
              props.state.error !== null && h('div', { class: css.status, role: 'alert' }, [
                props.t('onboardingSaveFailed'),
                h(Button, { disabled: busy, onClick: onRetry }, { default: () => [props.t('onboardingRetry')] }),
              ]),
              currentStep !== 'welcome' && h('footer', { class: css.navigation }, [
                h('button', {
                  type: 'button',
                  disabled: busy,
                  onClick: () => {
                    click('back')
                    go(currentStep === 'credit' ? 'welcome' : currentStep === 'purpose' ? 'credit' : 'purpose')
                  },
                }, [
                  h('span', { class: css.backIcon, style: { maskImage: `url(${backIcon})` }, 'aria-hidden': 'true' }),
                  props.t('onboardingBack'),
                ]),
                h('button', {
                  type: 'button',
                  disabled: busy,
                  onClick: () => {
                    click('skip')
                    dialog.value = currentStep === 'credit' ? 'credit-skip' : 'skip'
                  },
                }, [props.t('onboardingSkip')]),
              ]),
            ]),
          ],
        }),
        dialog.value !== null && h(OnboardingConfirmation, {
          kind: dialog.value,
          t: props.t,
          busy,
          canRecharge,
          onClose: popupClose,
          onContinueSetup: popupContinueSetup,
          onContinue: popupContinue,
          onRecharge: popupRecharge,
          onSkip: popupSkip,
        }),
      ]
    }
  },
})
