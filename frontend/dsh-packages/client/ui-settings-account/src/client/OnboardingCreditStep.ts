/** Credit introduction retains the action ordering selected on first entry. */
import { defineComponent, h, type PropType, type ShallowRef } from 'vue'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { DesktopOnboardingProps } from './onboarding-contract.ts'
import { OnboardingIllustration } from './OnboardingIllustration.ts'
import art from './assets/onboarding-recharge.webp'
import artDark from './assets/onboarding-recharge-dark.webp'
import artZh from './assets/onboarding-recharge-zh.webp'
import artZhDark from './assets/onboarding-recharge-zh-dark.webp'
import css from './DesktopOnboarding.module.css'

/** @param props - credit facts, localized content and recharge/navigation actions. @returns the credit step. */
export const OnboardingCreditStep = defineComponent({
  name: 'OnboardingCreditStep',
  props: {
    t: { type: Function as PropType<DesktopOnboardingProps['t']>, required: true },
    locale: { type: String, required: true },
    colorScheme: { type: String as PropType<'light' | 'dark'>, required: true },
    heading: { type: Object as PropType<ShallowRef<HTMLHeadingElement | null>>, required: true },
    busy: { type: Boolean, required: true },
    funded: { type: Boolean, required: true },
    canRecharge: { type: Boolean, required: true },
    onContinue: { type: Function as PropType<() => void>, required: true },
    onRecharge: { type: Function as PropType<() => void>, required: true },
    onLater: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    return () => h('div', { class: `${css.content} ${css.credit}` }, [
      h(OnboardingIllustration, {
        className: css.creditIllustration ?? '',
        src: props.locale === 'zh' ? artZh : art,
        darkSrc: props.locale === 'zh' ? artZhDark : artDark,
        colorScheme: props.colorScheme,
      }),
      h('div', { class: css.copy }, [
        h('h1', { id: 'desktop-onboarding-title', ref: props.heading, tabindex: -1 }, [props.t('onboardingCredit')]),
        h('p', { class: css.heroDescription }, [props.t('onboardingCreditDescription')]),
        h('div', { class: css.creditActions }, [
          h(Button, {
            className: css.action ?? '',
            variant: 'primary',
            disabled: props.busy || (!props.funded && !props.canRecharge),
            onClick: props.funded ? props.onContinue : props.onRecharge,
          }, { default: () => [props.t(props.funded ? 'onboardingContinue' : 'onboardingTopUp')] }),
          h(Button, {
            variant: 'outline',
            className: `${css.action} ${css.laterAction}`,
            disabled: props.busy || (props.funded && !props.canRecharge),
            onClick: props.funded ? props.onRecharge : props.onLater,
          }, { default: () => [props.t(props.funded ? 'onboardingFundedTopUp' : 'onboardingLater')] }),
        ]),
      ]),
    ])
  },
})
