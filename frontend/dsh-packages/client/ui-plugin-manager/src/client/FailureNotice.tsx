/** A failure this page retries in place: the failure sentence, its retry, and any failure rows under them. */
import { defineComponent, h } from 'vue'
import { Button, IconWarningOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './PluginManagerPage.module.css'

export const FailureNotice = defineComponent((props: {
  readonly message: string
  readonly retryLabel: string
  readonly retryDisabled?: boolean | undefined
  readonly onRetry: () => void
}, { attrs, slots }) => {
  return () => h('div', { class: css.failure, ...attrs }, [
    h(IconWarningOutlineRegular, { class: css.failureIcon }),
    h('div', { class: css.failureBody }, [
      h('div', { class: css.failureHead }, [
        h('p', { class: css.failureText, role: 'alert' }, props.message),
        h(Button, { variant: 'outline', size: 'sm', class: css.failureRetry, disabled: props.retryDisabled, onClick: props.onRetry }, {
          default: () => props.retryLabel,
        }),
      ]),
      slots.default?.(),
    ]),
  ])
}, { props: ['message', 'retryLabel', 'retryDisabled', 'onRetry'], inheritAttrs: false })
