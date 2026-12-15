/** Credit and setup confirmations with contained keyboard focus. */
import { defineComponent, h, type PropType } from 'vue'
import { Button, IconCloseOutlineRegular, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { DesktopOnboardingProps } from './onboarding-contract.ts'
import css from './DesktopOnboarding.module.css'

/** The action requiring confirmation, including skipping directly from the credit page. */
export type OnboardingConfirmationKind = 'credit' | 'credit-skip' | 'skip'

/** @param props - confirmation action, localized copy and navigation callbacks. @returns a focus-contained dialog. */
export const OnboardingConfirmation = defineComponent({
  name: 'OnboardingConfirmation',
  props: {
    kind: { type: String as PropType<OnboardingConfirmationKind>, required: true },
    t: { type: Function as PropType<DesktopOnboardingProps['t']>, required: true },
    busy: { type: Boolean, required: true },
    canRecharge: { type: Boolean, required: true },
    onClose: { type: Function as PropType<() => void>, required: true },
    onContinueSetup: { type: Function as PropType<() => void>, required: true },
    onContinue: { type: Function as PropType<() => void>, required: true },
    onRecharge: { type: Function as PropType<() => void>, required: true },
    onSkip: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    return () => {
      const credit = props.kind !== 'skip'
      const title = props.t(credit ? 'onboardingNoCreditTitle' : 'onboardingSkipTitle')
      return h(Modal, { open: true, headless: true, backdropBlur: false, title, onClose: props.onClose }, {
        default: () => [
          h('div', { class: css.confirmation }, [
            h('div', { class: css.confirmationHeading }, [
              h('h2', null, [title]),
              h('button', { type: 'button', class: css.confirmationClose, 'aria-label': props.t('close'), onClick: props.onClose }, [
                h(IconCloseOutlineRegular, { size: 14 }),
              ]),
            ]),
            h('p', null, [props.t(credit ? 'onboardingNoCreditDescription' : 'onboardingSkipDescription')]),
            h('div', { class: css.confirmationActions }, [
              h(Button, {
                className: css.dialogButton ?? '',
                variant: 'outline',
                disabled: props.busy,
                onClick: props.kind === 'credit-skip' ? props.onSkip : props.kind === 'credit' ? props.onContinue : props.onContinueSetup,
              }, { default: () => [props.t(credit ? 'onboardingUnderstood' : 'onboardingKeepSetting')] }),
              h(Button, {
                className: css.dialogButton ?? '',
                variant: 'primary',
                disabled: props.busy || (credit && !props.canRecharge),
                onClick: credit ? props.onRecharge : props.onSkip,
              }, { default: () => [props.t(credit ? 'onboardingGoTopUp' : 'onboardingEnter')] }),
            ]),
          ]),
        ],
      })
    }
  },
})
