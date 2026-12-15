/** Work-detail choices with radio-group keyboard navigation. */
import { defineComponent, h, type PropType, type ShallowRef } from 'vue'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { OnboardingProcess } from '../onboarding-settings.ts'
import type { DesktopOnboardingProps } from './onboarding-contract.ts'
import compactIcon from './assets/onboarding-compact.svg'
import standardIcon from './assets/onboarding-standard.svg'
import detailedIcon from './assets/onboarding-detailed.svg'
import css from './DesktopOnboarding.module.css'

const options = [
  { value: 'compact', titleKey: 'onboardingCompact', descriptionKey: 'onboardingCompactDescription', icon: compactIcon, size: 40 },
  { value: 'standard', titleKey: 'onboardingStandard', descriptionKey: 'onboardingStandardDescription', icon: standardIcon, size: 36 },
  { value: 'detailed', titleKey: 'onboardingDetailed', descriptionKey: 'onboardingDetailedDescription', icon: detailedIcon, size: 36 },
] as const

/** @param props - selected detail, localized copy and persistence callbacks. @returns the process step. */
export const OnboardingProcessStep = defineComponent({
  name: 'OnboardingProcessStep',
  props: {
    t: { type: Function as PropType<DesktopOnboardingProps['t']>, required: true },
    heading: { type: Object as PropType<ShallowRef<HTMLHeadingElement | null>>, required: true },
    busy: { type: Boolean, required: true },
    process: { type: String as PropType<OnboardingProcess | null>, default: null },
    onSelect: { type: Function as PropType<(value: OnboardingProcess) => void>, required: true },
    onComplete: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    const onKeyDown = (event: KeyboardEvent, value: OnboardingProcess) => {
      if (props.busy) return
      const direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
      if (direction === 0) return
      event.preventDefault()
      const nextIndex = (options.findIndex(option => option.value === value) + direction + options.length) % options.length
      const next = options[nextIndex as 0 | 1 | 2]
      props.onSelect(next.value)
      const current = event.currentTarget as HTMLElement | null
      current?.parentElement?.querySelector<HTMLButtonElement>(`[data-process="${next.value}"]`)?.focus()
    }
    const completeStep = (): void => { if (!props.busy) props.onComplete() }

    return () => h('div', { class: `${css.content} ${css.process}` }, [
      h('div', { class: css.copy }, [
        h('h1', { id: 'desktop-onboarding-title', ref: props.heading, tabindex: -1 }, [props.t('onboardingProcess')]),
        h('p', { class: css.subtitle }, [props.t('onboardingProcessDescription')]),
      ]),
      h('div', { class: css.processCards, role: 'radiogroup', 'aria-labelledby': 'desktop-onboarding-title' },
        options.map(option => h('button', {
          type: 'button',
          role: 'radio',
          key: option.value,
          'data-process': option.value,
          'aria-checked': props.process === option.value,
          tabindex: props.process === option.value || (props.process === null && option.value === 'compact') ? 0 : -1,
          class: `${css.card} ${props.process === option.value ? css.selected : ''}`,
          'aria-disabled': props.busy,
          onClick: () => { if (!props.busy) props.onSelect(option.value) },
          onKeydown: (event: KeyboardEvent) => { onKeyDown(event, option.value) },
        }, [
          h('span', { class: css.processIcon }, [h('img', { src: option.icon, width: option.size, height: option.size, alt: '' })]),
          h('span', { class: css.cardTitle }, [props.t(option.titleKey)]),
          h('span', { class: css.cardDescription }, [props.t(option.descriptionKey)]),
        ])),
      ),
      h('div', { class: css.primaryAction }, [
        props.process !== null && h(Button, {
          className: css.action ?? '',
          variant: 'primary',
          'aria-disabled': props.busy,
          onClick: completeStep,
        }, { default: () => [props.t('onboardingEnter')] }),
      ]),
    ])
  },
})
