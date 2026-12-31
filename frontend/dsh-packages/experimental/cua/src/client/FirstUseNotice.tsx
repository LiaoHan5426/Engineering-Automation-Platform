/** In-composer first-use notice shown once before the initial Computer Use application selection (Vue 3). */
import { defineComponent, h, onBeforeUnmount, shallowRef, useId } from 'vue'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ComposerChainProps } from '@deepseek-ai/dsh-client-ui-conversation-vue/client'
import type { QuestionComposerProps } from '@deepseek-ai/dsh-client-ui-user-questions-vue/client'
import {
  CUA_FIRST_USE_ACK,
  CUA_FIRST_USE_MACOS_DETAIL,
  CUA_FIRST_USE_QUESTION_ID,
  isCuaFirstUseQuestion,
} from '../first-use.ts'
import pluginIcon from './assets/icon.svg'
import css from './FirstUseNotice.module.css'

export { CUA_FIRST_USE_QUESTION_ID }

const NOTICE_POINTS = [
  { label: 'firstUse.approvalLabel', body: 'firstUse.approvalBody' },
  { label: 'firstUse.backgroundLabel', body: 'firstUse.backgroundBody' },
  { label: 'firstUse.stopLabel', body: 'firstUse.stopBody' },
] as const

export function selectFirstUseNotice(pending: ComposerChainProps['pendingInteraction']) {
  if (pending?.kind !== 'question' || pending.callId !== undefined || pending.questions.length !== 1) return null
  const item = pending.questions[0] as (typeof pending.questions)[number]
  if (!isCuaFirstUseQuestion(item)) return null
  return { pending, item, acknowledge: CUA_FIRST_USE_ACK, macos: item.detail === CUA_FIRST_USE_MACOS_DETAIL }
}

export type FirstUseNoticeProps = PropsRuntime<'conversation.composer'> &
  PropsLocale<'cuaPermissions'> &
  Pick<QuestionComposerProps, 'useQuestionCard'> & {
    readonly matched: NonNullable<ReturnType<typeof selectFirstUseNotice>>
    readonly openDetails?: () => void
  }

const FirstUseNoticeCard = defineComponent(
  (props: FirstUseNoticeProps) => {
    const titleId = useId()
    const countdown = props.useQuestionCard(props.matched.pending.key, snapshot => snapshot?.autoReject)
    const answered = shallowRef(false)
    let waiting = false
    let active = true
    onBeforeUnmount(() => {
      active = false
    })

    const canAnswer = () => {
      const { pending } = props.matched
      return pending.snapshot().channel !== 'none' && !pending.snapshot().closed
    }

    const submit = () => {
      if (waiting || !canAnswer()) return
      waiting = true
      answered.value = true
      void props.matched.pending
        .answer({ answers: [{ id: props.matched.item.id, selected: [props.matched.acknowledge] }] })
        .catch(() => {
          if (!active || !canAnswer()) return
          waiting = false
          answered.value = false
        })
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as Element
      const currentTarget = event.currentTarget as Element | null
      if (
        event.defaultPrevented ||
        currentTarget === null ||
        !currentTarget.contains(document.activeElement) ||
        target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]') !== null
      ) {
        return
      }
      if (event.key !== 'Enter') return
      if (target.closest('button, a[href], [role="button"]') !== null) return
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      event.preventDefault()
      event.stopPropagation()
      if (event.repeat || event.isComposing) return
      submit()
    }

    return () => {
      const { macos } = props.matched
      const { openDetails, t } = props
      const hold = answered.value ? undefined : countdown.value?.hold
      let acknowledgeLabel = t('firstUse.acknowledge')
      if (countdown.value !== undefined) {
        const seconds = Math.max(0, Math.ceil(countdown.value.remainingMs / 1000))
        acknowledgeLabel = t('firstUse.acknowledgeCountdown', { seconds })
      }
      const settingsFirst = macos && openDetails !== undefined
      const settingsButton =
        openDetails !== undefined
          ? h(
              Button,
              { variant: settingsFirst ? 'primary' : 'outline', disabled: answered.value, onClick: openDetails },
              { default: () => t('firstUse.openSettings') },
            )
          : null
      const acknowledgeButton = h(
        Button,
        {
          variant: settingsFirst ? 'outline' : 'primary',
          className: css.acknowledge ?? '',
          disabled: answered.value,
          onClick: submit,
        },
        { default: () => acknowledgeLabel },
      )

      return h(
        'div',
        {
          class: css.root,
          'data-cua-first-use': props.matched.pending.key,
          'aria-busy': answered.value,
          onKeydown: handleKeyDown,
        },
        [
          h(
            'section',
            {
              class: css.card,
              role: 'region',
              'aria-labelledby': titleId,
              onMousemove: hold,
              onFocusin: hold,
              onKeydownCapture: hold,
            },
            [
              h('div', { class: css.header }, [
                h('img', { class: css.headerIcon, src: pluginIcon, alt: '', width: 28, height: 28 }),
                h('h3', { id: titleId, class: css.title }, t('firstUse.title')),
              ]),
              h('div', { class: css.body, tabindex: 0 }, [
                h('p', { class: css.lead }, t('firstUse.lead')),
                macos ? h('p', { class: css.lead }, t('firstUse.macosPermissions')) : null,
                h(
                  'ul',
                  { class: css.list },
                  NOTICE_POINTS.map(point =>
                    h('li', { key: point.label, class: css.item }, [
                      h('div', { class: css.itemContent }, [
                        h('span', { class: css.itemLabel }, t(point.label)),
                        h('span', { class: css.itemBody }, t(point.body)),
                      ]),
                    ]),
                  ),
                ),
                h('p', { class: css.hint }, t('firstUse.settingsHint')),
              ]),
              h('div', { class: css.actionRow }, settingsFirst ? [acknowledgeButton, settingsButton] : [settingsButton, acknowledgeButton]),
            ],
          ),
        ],
      )
    }
  },
  { props: ['matched', 'useQuestionCard', 'openDetails', 't'], inheritAttrs: false },
)

export const FirstUseNotice = defineComponent(
  (props: FirstUseNoticeProps) => {
    return () => h(FirstUseNoticeCard, { key: props.matched.pending.key, ...props })
  },
  {
    props: ['matched', 'useQuestionCard', 'openDetails', 't', 'sessionId', 'pendingInteraction'],
    inheritAttrs: false,
  },
)
