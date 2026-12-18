/** The notice above the composer agent-preset chip. */
import { defineComponent, h, shallowRef, useId, watch } from 'vue'
import { IconAgentPresetOutlineRegular, IconCloseOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './ComposerPresetNotice.module.css'

export interface ComposerPresetNoticeProps {
  readonly title: string
  readonly body: string
  readonly closeLabel: string
  readonly onClose: () => void
  readonly onYield: () => void
}

const COMPOSER_CARD = '[data-composer-card]'
const COMPOSER_EDITOR = '[data-composer-input]'
const EDITOR_INPUT_EVENTS = ['beforeinput', 'input'] as const
const ARROW_OUTLINE = 'M0 .5A4 4 0 0 1 2.828 1.672L6.586 5.43A2 2 0 0 0 9.414 5.43L13.172 1.672A4 4 0 0 1 16 .5'
const ARROW_AREA = `${ARROW_OUTLINE}V0H0Z`

export const ComposerPresetNotice = defineComponent((props: ComposerPresetNoticeProps) => {
  const titleId = useId()
  const root = shallowRef<HTMLSpanElement | null>(null)

  watch(
    [root, () => props.onYield],
    ([el, onYield], _prev, onCleanup) => {
      const card = el?.closest(COMPOSER_CARD)
      if (card === null || card === undefined) return
      const onInput = (event: Event): void => {
        if (event.target instanceof Element && event.target.closest(COMPOSER_EDITOR) !== null) onYield()
      }
      for (const type of EDITOR_INPUT_EVENTS) card.addEventListener(type, onInput)
      onCleanup(() => {
        for (const type of EDITOR_INPUT_EVENTS) card.removeEventListener(type, onInput)
      })
    },
    { flush: 'post' },
  )

  const closeOnEscape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    props.onClose()
  }
  const yieldToEditor = (event: MouseEvent): void => {
    (event.currentTarget as HTMLElement).closest(COMPOSER_CARD)?.querySelector<HTMLElement>(COMPOSER_EDITOR)?.focus()
    props.onYield()
  }
  const close = (event: MouseEvent): void => {
    event.stopPropagation()
    props.onClose()
  }

  return () => h('span', {
    ref: root,
    role: 'note',
    'aria-labelledby': titleId,
    class: css.notice,
    onKeydown: closeOnEscape,
    onClick: yieldToEditor,
  }, [
    h(IconAgentPresetOutlineRegular, { class: css.icon }),
    h('span', { id: titleId, class: css.title }, props.title),
    h('span', { class: css.body }, props.body),
    h('button', { type: 'button', class: css.close, 'aria-label': props.closeLabel, onClick: close }, [
      h(IconCloseOutlineRegular, { size: 10 }),
    ]),
    h('svg', { class: css.arrow, viewBox: '0 0 16 7', width: 16, height: 7, 'aria-hidden': 'true' }, [
      h('path', { class: css.arrowArea, d: ARROW_AREA }),
      h('path', { class: css.arrowEdge, d: ARROW_OUTLINE }),
    ]),
  ])
}, { props: ['title', 'body', 'closeLabel', 'onClose', 'onYield'], inheritAttrs: false })
