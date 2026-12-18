/** Shared approval presentation; each caller retains its decision policy and answer channel. */
import { defineComponent, h, onBeforeUnmount, shallowRef } from 'vue'
import { Button, Checkbox, StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { FactoryComponentPropsOf } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from './contract/slots.ts'
import css from './ApprovalPanel.module.css'
import { ApprovalWarning } from './ApprovalWarning.tsx'

/**
 * Render one decision with caller-owned actions and an optional remember toggle.
 */
export function ApprovalCard(props: FactoryComponentPropsOf<'conversation.approval.card'>) {
  return h(ApprovalFlow, { ...props, key: props.requestKey })
}

const ApprovalFlow = defineComponent(
  (props: FactoryComponentPropsOf<'conversation.approval.card'>) => {
    const answered = shallowRef(false)
    const remembered = shallowRef(false)
    let waiting = false
    let active = true
    let composing = false
    let compositionEnded = false
    onBeforeUnmount(() => {
      active = false
    })
    const currentAllow = () => (remembered.value && props.remember !== undefined ? props.remember.onAllow : props.onAllow)
    const currentReject = () => (remembered.value && props.remember !== undefined ? props.remember.onReject : props.onReject)
    const answer = (send: () => Promise<void>): void => {
      if (waiting || !props.canAnswer()) return
      waiting = true
      answered.value = true
      void send().catch(() => {
        if (!active || !props.canAnswer()) return
        waiting = false
        answered.value = false
      })
    }
    const keydown = (event: KeyboardEvent): void => {
      const element = event.target as Element
      if (
        !(event.currentTarget instanceof HTMLDivElement) ||
        event.defaultPrevented ||
        !event.currentTarget.contains(document.activeElement) ||
        element.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]') !== null
      ) {
        return
      }
      if (event.key !== 'Enter' && event.key !== 'Escape') return
      if (event.key === 'Enter' && element.closest('button, a[href], [role="button"]') !== null) return
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      event.preventDefault()
      event.stopPropagation()
      // oxlint-disable-next-line typescript/no-deprecated -- IME 229 covers engines without isComposing.
      if (event.repeat || composing || compositionEnded || event.isComposing || event.keyCode === 229) return
      answer(event.key === 'Enter' ? currentAllow() : currentReject())
    }
    return () => {
      const { requestKey, title, description, subject, warning, allowLabel, remember, rejectCountdown, t, useDocumentPortal } = props
      const detail = props.callId === undefined ? null : props.renderSlot('conversation.approval.detail', { callId: props.callId })
      const clearCountdown = answered.value ? undefined : rejectCountdown?.onClear
      let rejectLabel = t('reject')
      if (rejectCountdown !== undefined) {
        const seconds = Math.max(0, Math.ceil(rejectCountdown.remainingMs / 1000))
        rejectLabel = t('rejectCountdown', { seconds })
      }
      return h(
        'div',
        {
          class: css.root,
          'data-approval-key': requestKey,
          'aria-busy': answered.value,
          onKeydown: keydown,
          onKeyupCapture: () => {
            compositionEnded = false
          },
          onCompositionstartCapture: () => {
            composing = true
          },
          onCompositionendCapture: () => {
            composing = false
            compositionEnded = true
          },
        },
        [
          h(
            'div',
            {
              class: [css.card, subject !== undefined && css.withSubject, remember !== undefined && css.withRemember]
                .filter(Boolean)
                .join(' '),
              onMousemove: clearCountdown,
              onFocusinCapture: clearCountdown,
              onKeydownCapture: clearCountdown,
            },
            [
              h('div', { class: css.strip }, [h(StateDot, { state: answered.value ? 'ongoing' : 'warning' }), t('waiting')]),
              h(
                'div',
                {
                  class: css.body,
                  'data-approval-scroll': '',
                  tabIndex: 0,
                  role: 'group',
                  'aria-label': t('detail.aria'),
                },
                [
                  subject !== undefined &&
                    h('div', { class: css.subject }, [
                      subject.icon !== undefined &&
                        h('img', { src: subject.icon, alt: '', width: 40, height: 40, draggable: false }),
                      h('strong', null, [subject.name]),
                    ]),
                  h('div', { class: css.heading }, [
                    h('div', { class: css.headline }, [title]),
                    warning !== undefined && h(ApprovalWarning, { warning, useDocumentPortal }),
                  ]),
                  description !== undefined && h('p', { class: css.description }, [description]),
                  detail !== null && h('div', { class: css.command }, [detail]),
                ],
              ),
              remember !== undefined &&
                h('div', { class: css.rememberRow }, [
                  h(Checkbox, {
                    checked: remembered.value,
                    disabled: answered.value,
                    label: t(subject !== undefined ? 'rememberChoiceForApp' : 'rememberChoice'),
                    onChange: (next: boolean) => {
                      remembered.value = next
                    },
                  }),
                ]),
              h('div', { class: css.actionRow }, [
                h(
                  Button,
                  {
                    variant: 'outline',
                    className: css.reject ?? '',
                    disabled: answered.value,
                    onClick: () => {
                      answer(currentReject())
                    },
                  },
                  { default: () => [rejectLabel] },
                ),
                h(
                  Button,
                  {
                    variant: 'primary',
                    disabled: answered.value,
                    onClick: () => {
                      answer(currentAllow())
                    },
                  },
                  { default: () => [allowLabel ?? (remember !== undefined ? t('allow') : t('allowOnce'))] },
                ),
              ]),
            ],
          ),
        ],
      )
    }
  },
  {
    name: 'ApprovalFlow',
    inheritAttrs: false,
    props: [
      'requestKey',
      'title',
      'description',
      'subject',
      'warning',
      'allowLabel',
      'canAnswer',
      'onAllow',
      'onReject',
      'remember',
      'rejectCountdown',
      't',
      'callId',
      'renderSlot',
      'useDocumentPortal',
    ],
  },
)
