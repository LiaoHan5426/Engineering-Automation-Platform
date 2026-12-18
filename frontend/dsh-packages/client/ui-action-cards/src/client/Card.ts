/** The card frame below a completed answer (title, folded brief, the kind's body or a dismiss-only fallback) and the hidden card block. */
import { computed, defineComponent, h, ref, useId, type DefineComponent, type PropType, type VNodeChild } from 'vue'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime, Translate } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {
  ActionCardDecision, ActionCardFence, ActionCardFields, ActionCardId, ActionCardProposal, ActionCardResult, ActionCardView,
} from '@deepseek-ai/dsh-action-cards/types'
import type {} from '@deepseek-ai/dsh-client-ui-chat-vue/client'
import type { ActionCardKey } from './locales.ts'
import type { FoldedTextProps, RegisteredBody } from './registry.ts'
import { asRef } from './vue-hook.ts'
import css from './Card.module.css'

/** Session-bound actions and registered bodies, without a service in the component. */
export interface TailInjected {
  /**
   * Send one user action for a card of the displayed Session.
   * @param cardId - the card's id.
   * @param verb - `dismiss` or one of the kind's verbs.
   * @param payload - kind-defined fields.
   * @returns the Host result, or undefined when the reply was lost.
   */
  act: (cardId: ActionCardId, verb: string, payload?: ActionCardFields) => Promise<ActionCardResult | undefined>
  /**
   * Bind a body's own locale namespace.
   * @param locale - namespace the body declared.
   * @returns its translator.
   */
  bind: (locale: string) => Translate
  hooks: { bodies: HostObservable<ReadonlyMap<string, RegisteredBody>> }
  sessionId: SessionId
}

type TailProps = Pick<PropsRuntime<'conversation.chat.turnTail'>, 'turn' | 'useProjection'>
  & PropsLocale<'actionCards'> & InjectFace<TailInjected>

/** Graphemes drawn about twice as wide as a Latin letter: CJK scripts, CJK punctuation and fullwidth forms. */
const WIDE_GRAPHEME = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}　-〿＀-｠￠-￦]/u
/** Preview budget in Latin-letter widths, about two card lines at desktop width. */
const FOLD_WIDTH = 260

/**
 * Fold omitted text without measuring layout; a wide grapheme counts twice so Chinese and English fold near the
 * same line. The full text is never altered.
 * @param props - text and its localized toggle labels.
 * @returns the paragraph and, when text was omitted, its toggle.
 */
export const FoldedText: DefineComponent<FoldedTextProps> = defineComponent({
  name: 'FoldedText',
  props: {
    text: { type: String, required: true },
    expandLabel: { type: String, required: true },
    collapseLabel: { type: String, required: true },
  },
  setup(props) {
    const id = useId()
    const expanded = ref(false)
    const preview = computed(() => {
      const compact = props.text.replace(/\s+/g, ' ').trim()
      const characters = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(compact), part => part.segment)
      let width = 0
      for (const [index, character] of characters.entries()) {
        width += WIDE_GRAPHEME.test(character) ? 2 : 1
        if (width > FOLD_WIDTH) return `${characters.slice(0, index).join('').trimEnd()}…`
      }
      return undefined
    })
    const toggle = (): void => { expanded.value = !expanded.value }
    return () => [
      h('p', { id, class: css.text }, expanded.value || preview.value === undefined ? props.text : preview.value),
      preview.value !== undefined
        ? h(Button, {
          variant: 'ghost',
          size: 'sm',
          class: css.toggle,
          'aria-expanded': expanded.value,
          'aria-controls': id,
          onClick: toggle,
        }, () => (expanded.value ? props.collapseLabel : props.expandLabel))
        : null,
    ]
  },
}) as unknown as DefineComponent<FoldedTextProps>

/** The projection admits at most one card per turn; should several exist, the lowest card id is shown. */
function proposalOf(view: ActionCardView | undefined, turn: number): ActionCardProposal | undefined {
  let found: ActionCardProposal | undefined
  for (const proposal of Object.values(view?.proposals ?? {})) {
    if (proposal.turn === turn && (found === undefined || proposal.cardId < found.cardId)) found = proposal
  }
  return found
}

function decisionOf(view: ActionCardView | undefined, cardId: string): ActionCardDecision | undefined {
  return view !== undefined && Object.hasOwn(view.decisions, cardId) ? view.decisions[cardId] : undefined
}

/** Language of the answer blocks that offer cards; the Host reads each card from its block. */
export const ACTION_CARD_FENCE: ActionCardFence = 'action-card'

/**
 * Hide an `action-card` block wherever the Chat flow renders Markdown: its card appears below the turn's final answer.
 * @returns nothing, so the block's JSON is never shown.
 */
export function HiddenCardBlock(): null {
  return null
}

/** Title, brief and Not now for a card whose kind registered no body in this browser or whose body rejects its `details`. */
const FallbackBody = defineComponent({
  name: 'FallbackBody',
  props: {
    summary: { type: null as unknown as PropType<VNodeChild>, required: true },
    decision: { type: Object as PropType<ActionCardDecision | undefined>, default: undefined },
    act: { type: Function as PropType<(verb: string) => Promise<ActionCardResult | undefined>>, required: true },
    t: { type: Function as PropType<PropsLocale<'actionCards'>['t']>, required: true },
  },
  setup(props) {
    const pending = ref(false)
    const error = ref<ActionCardKey | undefined>(undefined)
    const dismiss = async (): Promise<void> => {
      pending.value = true
      error.value = undefined
      try {
        const result = await props.act('dismiss')
        if (result === undefined) error.value = 'transport'
        else if (result.status === 'refused' || result.status === 'unconfirmed') error.value = 'unavailable'
      } catch {
        // A lost reply does not prove failure; replay supplies the durable decision.
        error.value = 'transport'
      } finally {
        pending.value = false
      }
    }
    const dismissCard = (): void => { void dismiss() }
    return () => h('div', { class: css.body }, [
      props.summary,
      props.decision?.phase === 'dismissed' ? h('p', { role: 'status', class: css.status }, props.t('dismissed')) : null,
      error.value !== undefined ? h('p', { role: 'alert', class: css.status }, props.t(error.value)) : null,
      props.decision === undefined
        ? h('footer', { class: css.footer }, [
          h(Button, { variant: 'ghost', size: 'sm', disabled: pending.value, onClick: dismissCard }, () => props.t('dismiss')),
        ])
        : null,
    ])
  },
})

export type ActionCardProps = {
  proposal: ActionCardProposal
  decision: ActionCardDecision | undefined
} & InjectFace<TailInjected> & PropsLocale<'actionCards'>

/**
 * Render the frame around one card.
 * @param props - the card, its state, registered bodies and actions.
 * @returns the card section.
 */
export const ActionCard: DefineComponent<ActionCardProps> = defineComponent((props: ActionCardProps) => {
  const bodyRef = asRef(props.useBodies(bodies => bodies.get(props.proposal.action)))
  const send = (verb: string, payload?: ActionCardFields) => props.act(props.proposal.cardId, verb, payload)
  return () => {
    const summary: VNodeChild = [
      h('strong', { class: css.title }, props.proposal.title),
      h(FoldedText, {
        text: props.proposal.brief,
        expandLabel: props.t('expandBrief'),
        collapseLabel: props.t('collapseBrief'),
      }),
    ]
    const fallback: VNodeChild = h(FallbackBody, {
      summary,
      decision: props.decision,
      act: send,
      t: props.t,
    })
    const body = bodyRef.value
    const content = body === undefined
      ? fallback
      : body.render({
        proposal: props.proposal,
        decision: props.decision,
        sessionId: props.sessionId,
        summary,
        fallback,
        Folded: FoldedText,
        act: send,
      }, props.bind(body.locale))
    return h('section', {
      class: css.card,
      'aria-label': props.proposal.title,
      'data-action-card': props.proposal.cardId,
      'data-action': props.proposal.action,
    }, [content])
  }
}, {
  name: 'ActionCard',
  props: ['proposal', 'decision', 'sessionId', 'act', 'bind', 'useBodies', 't'],
}) as unknown as DefineComponent<ActionCardProps>

/**
 * Place the card admitted in a turn after that turn's final answer, once the turn has ended with one.
 * @param props - Turn location, projection reader, registered bodies and Session-bound actions.
 * @returns the card, or null while the turn is open or when it ended without answer text.
 */
export const ActionCardTail: DefineComponent<TailProps> = defineComponent((props: TailProps) => {
  const viewRef = asRef(props.useProjection('actionCards'))
  return () => {
    const view = viewRef.value
    const proposal = proposalOf(view, props.turn.turn)
    if (proposal === undefined || props.turn.end === undefined || props.turn.data.get('turn-tail')?.closing == null) {
      return null
    }
    return h(ActionCard, {
      proposal,
      decision: decisionOf(view, proposal.cardId),
      sessionId: props.sessionId,
      act: props.act,
      bind: props.bind,
      useBodies: props.useBodies,
      t: props.t,
    })
  }
}, {
  name: 'ActionCardTail',
  props: ['turn', 'useProjection', 'sessionId', 'act', 'bind', 'useBodies', 't'],
}) as unknown as DefineComponent<TailProps>
