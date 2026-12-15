/** Welcome page with a required explicit start. */
import { defineComponent, h, type PropType, type ShallowRef } from 'vue'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { DesktopOnboardingProps } from './onboarding-contract.ts'
import { OnboardingIllustration } from './OnboardingIllustration.ts'
import art from './assets/onboarding-welcome.webp'
import artDark from './assets/onboarding-welcome-dark.webp'
import artZh from './assets/onboarding-welcome-zh.webp'
import artZhDark from './assets/onboarding-welcome-zh-dark.webp'
import css from './DesktopOnboarding.module.css'

/** @param props - localized content, focus target and navigation. @returns the welcome step. */
export const OnboardingWelcomeStep = defineComponent({
  name: 'OnboardingWelcomeStep',
  props: {
    t: { type: Function as PropType<DesktopOnboardingProps['t']>, required: true },
    locale: { type: String, required: true },
    colorScheme: { type: String as PropType<'light' | 'dark'>, required: true },
    heading: { type: Object as PropType<ShallowRef<HTMLHeadingElement | null>>, required: true },
    busy: { type: Boolean, required: true },
    onStart: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    return () => h('div', { class: `${css.content} ${css.welcome}` }, [
      h('div', { class: css.copy }, [
        h('h1', { id: 'desktop-onboarding-title', ref: props.heading, tabindex: -1 }, [
          props.t('onboardingWelcome'),
          ' ',
          h('em', { class: css.brand }, [props.t('onboardingBrand')]),
        ]),
        h('p', { class: css.heroDescription }, [props.t('onboardingIntroduction')]),
        h(Button, { variant: 'primary', className: `${css.action} ${css.start}`, disabled: props.busy, onClick: props.onStart }, {
          default: () => [props.t('onboardingStart')],
        }),
      ]),
      h('div', { class: css.welcomeIllustration, 'aria-hidden': 'true' }, [
        h(OnboardingIllustration, {
          className: css.welcomeArtwork ?? '',
          src: props.locale === 'zh' ? artZh : art,
          darkSrc: props.locale === 'zh' ? artZhDark : artDark,
          colorScheme: props.colorScheme,
        }),
      ]),
    ])
  },
})
