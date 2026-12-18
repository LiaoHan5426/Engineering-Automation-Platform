/** Hand-back of a taken-over Agent terminal: the floating action, its foreground confirmation and its failure notice. */
import { defineComponent, Fragment, h, shallowRef } from 'vue'
import { Button, Modal, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { TerminalView } from '@deepseek-ai/dsh-api-terminal-controller/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from './locales.ts'
import css from './terminal.module.css'

export interface TerminalHandBackProps extends PropsLocale<'sidebarTerminal'> {
  readonly model: Pick<TerminalView, 'handBack'>
}

export const TerminalHandBack = defineComponent((props: TerminalHandBackProps) => {
  const confirming = shallowRef(false)
  const failure = shallowRef<string>()
  let requesting = false

  const handBack = async (confirmed: boolean): Promise<void> => {
    if (requesting) return
    requesting = true
    failure.value = undefined
    try {
      confirming.value = await props.model.handBack(confirmed) === 'needs-confirmation'
    } catch (error: unknown) {
      confirming.value = false
      failure.value = error instanceof Error ? error.message : String(error)
    } finally {
      requesting = false
    }
  }

  const request = () => { void handBack(false) }
  const confirm = () => { void handBack(true) }
  const cancel = () => { confirming.value = false }

  return () => h(Fragment, null, [
    failure.value !== undefined ? h('p', { class: css.error, role: 'alert' }, props.t('failed', { message: failure.value })) : null,
    h('div', { class: css.handBack }, [
      h(Tooltip, { label: props.t('handBack.hint'), side: 'bottom', delayMs: 500, portal: true }, {
        default: () => h(Button, { variant: 'outline', size: 'sm', class: css.handBackAction, onClick: request }, {
          default: () => props.t('handBack.action'),
        }),
      }),
    ]),
    h(Modal, {
      open: confirming.value,
      tone: 'warning',
      title: props.t('handBack.confirmTitle'),
      description: props.t('handBack.confirmBody'),
      closeLabel: props.t('handBack.close'),
      onClose: cancel,
    }, {
      footer: () => h(Fragment, null, [
        h(Button, { variant: 'outline', 'data-modal-autofocus': '', onClick: cancel }, {
          default: () => props.t('handBack.cancel'),
        }),
        h(Button, { variant: 'primary', onClick: confirm }, {
          default: () => props.t('handBack.action'),
        }),
      ]),
    }),
  ])
}, { props: ['model', 't'], inheritAttrs: false })
