/** Progress and recovery for one execution-host connection attempt. */
import { defineComponent, h, useId } from 'vue'
import { Button, CodeBlock, Modal, StateDot, focusWithoutRing } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ExecHostOptionConnectStage } from '../types.ts'
import type { Opening } from './host-connection.ts'
import type { NS } from './locales.ts'
import css from './ExecHostConnectDialog.module.css'

const stages: readonly ExecHostOptionConnectStage[] = ['connect', 'platform', 'node', 'daemon', 'ripgrep', 'start']
interface Props {
  opening: Opening
  t: PropsLocale<typeof NS>['t']
  onRetry: () => void
  onCancel: () => void
}

export const ExecHostConnectDialog = defineComponent((props: Props) => {
  const id = useId()
  let cancel: HTMLButtonElement | null = null
  function retry() {
    if (cancel) focusWithoutRing(cancel, { preventScroll: true })
    props.onRetry()
  }
  return () => {
    const { opening, t, onCancel } = props
    const { stage, failure } = opening
    const host = opening.host.displayName
    const reason = failure?.code === 'execHostOption/unavailable' ? failure.details.reason : undefined
    const message = reason ?? (failure?.code === 'execHostOption/unknown-host' ? 'hostUnavailable' : 'connectFailedBody')
    return h(Modal, {
      open: true, onClose: onCancel, closeLabel: t('close'),
      title: t(failure ? 'connectFailedTitle' : 'connectTitle', { host }),
      ...(failure ? { tone: 'warning' as const } : {}),
      className: css.dialog!, contentClassName: css.content!,
    }, {
      default: () => [
        failure ? h('p', { class: css.lead, role: 'alert' }, t(message, { host })) : [
          h('p', { class: css.lead }, t('connectHint')),
          h('div', { class: css.stage, role: 'status', id }, [
            h(StateDot, { state: 'ongoing', size: 14 }), t(stage ? `stage.${stage}` : 'connectWaiting'),
          ]),
          h('progress', { class: css.bar, 'aria-labelledby': id, max: stages.length, value: stage ? stages.indexOf(stage) : 0 }),
        ],
        h('div', { class: css.log, role: 'region', 'aria-label': t('connectLogTitle'), tabindex: 0 }, [
          h(CodeBlock, {
            className: css.logCard, code: opening.logs.join('\n'), copyLabel: t('logCopy'), copiedLabel: t('logCopied'),
            toolbarLabels: { codeLabel: t('connectLogTitle'), wrapLabel: t('logWrap'), unwrapLabel: t('logUnwrap') },
          }),
        ]),
      ],
      footer: () => [
        h(Button, { variant: 'outline', elementRef: (el: HTMLButtonElement | null) => { cancel = el }, 'data-modal-autofocus': '', onClick: onCancel }, () => t('cancel')),
        failure && h(Button, { variant: 'primary', onClick: retry }, () => t('connectRetry')),
      ],
    })
  }
}, { name: 'ExecHostConnectDialog', props: ['opening', 't', 'onRetry', 'onCancel'] })
