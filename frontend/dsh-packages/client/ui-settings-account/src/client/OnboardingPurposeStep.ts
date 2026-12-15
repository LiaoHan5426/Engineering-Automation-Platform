/** Work-purpose selection with controlled, independently selectable cards. */
import { defineComponent, h, shallowRef, watch, type PropType, type ShallowRef } from 'vue'
import { Button, FileTypeIcon, IconCheckOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { OnboardingPurpose } from '../onboarding-settings.ts'
import type { DesktopOnboardingProps } from './onboarding-contract.ts'
import officeIcon from './assets/onboarding-office.svg'
import codeIcon from './assets/onboarding-code.svg'
import css from './DesktopOnboarding.module.css'

const PurposeCard = defineComponent({
  name: 'PurposeCard',
  props: {
    purpose: { type: String as PropType<'office' | 'development'>, required: true },
    checked: { type: Boolean, required: true },
    t: { type: Function as PropType<DesktopOnboardingProps['t']>, required: true },
    onToggle: { type: Function as PropType<(value: 'office' | 'development') => void>, required: true },
  },
  setup(props) {
    let previous = props.checked
    const entering = shallowRef(false)
    watch(() => props.checked, (checked) => {
      entering.value = checked && !previous
      previous = checked
    }, { flush: 'post' })

    return () => {
      const titleKey = props.purpose === 'office' ? 'onboardingOffice' : 'onboardingDevelopment'
      const icons = props.purpose === 'office'
        ? (['word', 'ppt', 'excel', 'pdf', 'image'] as const)
        : (['typescript', 'javascript', 'sql', 'python', 'cpp'] as const)
      return h('div', { class: `${css.card} ${props.checked ? css.selected : ''} ${props.purpose === 'office' ? css.officeCard : ''}` }, [
        h('div', { class: css.cardTop }, [
          props.checked
            ? h('span', { class: `${css.fileIcons} ${entering.value ? css.iconsEntering : ''}`, 'aria-hidden': 'true' },
              icons.map(kind => h(FileTypeIcon, { key: kind, kind, size: 28 })))
            : h('img', { src: props.purpose === 'office' ? officeIcon : codeIcon, width: 40, height: 40, alt: '' }),
          h('label', { class: css.cardCheckbox }, [
            h('input', {
              type: 'checkbox',
              'aria-label': props.t(titleKey),
              checked: props.checked,
              onChange: () => { props.onToggle(props.purpose) },
            }),
            h('span', { class: css.indicator, 'aria-hidden': 'true' }, [h(IconCheckOutlineRegular)]),
          ]),
        ]),
        h('span', { class: css.cardTitle }, [props.t(titleKey)]),
        h('span', { class: css.cardDescription }, [props.t(props.purpose === 'office' ? 'onboardingOfficeDescription' : 'onboardingDevelopmentDescription')]),
      ])
    }
  },
})

/** @param props - selected purposes, localized copy and persistence callbacks. @returns the purpose step. */
export const OnboardingPurposeStep = defineComponent({
  name: 'OnboardingPurposeStep',
  props: {
    t: { type: Function as PropType<DesktopOnboardingProps['t']>, required: true },
    heading: { type: Object as PropType<ShallowRef<HTMLHeadingElement | null>>, required: true },
    busy: { type: Boolean, required: true },
    purpose: { type: String as PropType<OnboardingPurpose | null>, default: null },
    onSelect: { type: Function as PropType<(value: OnboardingPurpose | null) => void>, required: true },
    onContinue: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    const selected = (value: 'office' | 'development'): boolean => props.purpose === value || props.purpose === 'both'
    const toggle = (value: 'office' | 'development'): void => {
      if (props.busy) return
      const office = value === 'office' ? !selected('office') : selected('office')
      const development = value === 'development' ? !selected('development') : selected('development')
      props.onSelect(office && development ? 'both' : office ? 'office' : development ? 'development' : null)
    }
    const continueStep = (): void => { if (!props.busy) props.onContinue() }

    return () => h('div', { class: `${css.content} ${css.purpose}` }, [
      h('div', { class: css.copy }, [
        h('h1', { id: 'desktop-onboarding-title', ref: props.heading, tabindex: -1 }, [
          props.t('onboardingPurposePrefix'),
          ' ',
          h('em', { class: css.brand }, [props.t('onboardingBrand')]),
          ' ',
          props.t('onboardingPurposeSuffix'),
        ]),
        h('p', { class: css.subtitle }, [props.t('onboardingPurposeDescription')]),
      ]),
      h('div', { class: css.purposeCards }, (['office', 'development'] as const).map(value =>
        h(PurposeCard, { key: value, purpose: value, checked: selected(value), t: props.t, onToggle: toggle }),
      )),
      h('div', { class: css.primaryAction }, [
        props.purpose !== null && h(Button, {
          className: css.action ?? '',
          variant: 'primary',
          'aria-disabled': props.busy,
          onClick: continueStep,
        }, { default: () => [props.t('onboardingContinue')] }),
      ]),
    ])
  },
})
