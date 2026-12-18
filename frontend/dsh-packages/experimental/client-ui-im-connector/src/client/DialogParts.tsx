/** Shared parts of the bot dialogs: the headless card chrome, footer buttons, fields, choice menus and cards. */
import { defineComponent, h, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import type { PropType, VNodeChild } from 'vue'
import clsx from 'clsx'
import {
  Button, IconChevronDownOutlineRegular, IconCloseOutlineRegular, IconLoadingOutlineRegular, Menu, Modal,
  type MenuEntry,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import { failureText, type Translate } from './copy.ts'
import css from './Dialog.module.css'

/**
 * Render a bot dialog: header with title and close button, optional description, scrolling body, and footer actions.
 */
export const DialogFrame = defineComponent({
  name: 'DialogFrame',
  props: {
    title: { type: String, required: true },
    description: { type: String, default: undefined },
    closeLabel: { type: String, required: true },
    onClose: { type: Function as PropType<() => void>, required: true },
  },
  setup(props, { slots }) {
    const body = ref<HTMLDivElement | null>(null)
    let observer: ResizeObserver | undefined

    const attachBody = (): void => {
      observer?.disconnect()
      observer = undefined
      const scroll = body.value
      if (scroll === null) return
      const measure = (): void => {
        scroll.style.setProperty('--dialog-scrollbar-space', `${scroll.offsetWidth - scroll.clientWidth}px`)
      }
      measure()
      observer = new ResizeObserver(measure)
      observer.observe(scroll)
    }

    onMounted(attachBody)
    watch(body, attachBody)
    onBeforeUnmount(() => { observer?.disconnect() })

    return () => {
      const bodyNodes = slots.default?.()
      const hasBody = bodyNodes !== undefined && bodyNodes.length > 0
      return h(
        Modal,
        { open: true, headless: true, title: props.title, onClose: props.onClose, className: css.dialog as string },
        {
          default: () => [
            h('div', { class: css.content }, [
              h('div', { class: css.header }, [
                h('h2', { class: css.title }, props.title),
                h(
                  'button',
                  { type: 'button', class: css.close, 'aria-label': props.closeLabel, onClick: props.onClose },
                  [h(IconCloseOutlineRegular, { size: 14 })],
                ),
              ]),
              props.description === undefined ? null : h('p', { class: css.description }, props.description),
            ]),
            hasBody ? h('div', { ref: body, class: css.body }, bodyNodes) : null,
            h('div', { class: css.actions }, slots.footer?.()),
          ],
        },
      )
    }
  },
})

/**
 * The footer's secondary action, outlined.
 */
export const SecondaryButton = defineComponent({
  name: 'SecondaryButton',
  props: {
    onClick: { type: Function as PropType<() => void>, required: true },
    disabled: { type: Boolean, default: false },
  },
  setup(props, { slots }) {
    return () => h(Button, { variant: 'outline', className: css.secondaryButton, disabled: props.disabled, onClick: props.onClick }, slots)
  },
})

/**
 * The footer's primary action; while `busy` it shows the spinner in place of its label.
 */
export const PrimaryButton = defineComponent({
  name: 'PrimaryButton',
  props: {
    onClick: { type: Function as PropType<() => void>, required: true },
    disabled: { type: Boolean, default: false },
    busy: { type: Boolean, default: false },
    busyLabel: { type: String, default: undefined },
    danger: { type: Boolean, default: false },
  },
  setup(props, { slots }) {
    return () =>
      h(
        Button,
        {
          variant: props.danger ? 'outline' : 'primary',
          className: clsx(props.danger ? [css.secondaryButton, css.danger] : css.primaryButton),
          disabled: props.disabled || props.busy,
          'aria-label': props.busy ? props.busyLabel : undefined,
          onClick: props.onClick,
        },
        {
          default: () => (props.busy ? h(IconLoadingOutlineRegular, { className: css.spinner }) : slots.default?.()),
        },
      )
  },
})

/**
 * A failure inside a dialog.
 */
export function Failure({ error, t }: { readonly error: unknown; readonly t: Translate }) {
  const { summary, detail } = failureText(error, t)
  return h('p', { class: css.failure, role: 'alert' }, [
    h('span', null, summary),
    detail === undefined ? null : h('small', null, detail),
  ])
}

/**
 * One labeled text field.
 */
export const TextField = defineComponent({
  name: 'ImBotTextField',
  props: {
    label: { type: String, required: true },
    value: { type: String, required: true },
    onChange: { type: Function as PropType<(value: string) => void>, required: true },
    problem: { type: String, default: undefined },
    secret: { type: Boolean, default: false },
    placeholder: { type: String, default: undefined },
    disabled: { type: Boolean, default: false },
    autofocus: { type: Boolean, default: false },
    end: { type: null as unknown as PropType<VNodeChild>, default: undefined },
  },
  setup(props) {
    const id = useId()
    const noteId = `${id}-note`
    return () => {
      const control = h('input', {
        id,
        value: props.value,
        disabled: props.disabled,
        placeholder: props.placeholder,
        'aria-invalid': props.problem === undefined ? undefined : true,
        'aria-describedby': props.problem === undefined ? undefined : noteId,
        ...(props.autofocus ? { 'data-modal-autofocus': '' } : {}),
        class: css.input,
        type: props.secret ? 'password' : 'text',
        autocomplete: props.secret ? 'new-password' : 'off',
        spellcheck: false,
        onInput: (event: Event) => { props.onChange((event.target as HTMLInputElement).value) },
      })
      return h('div', { class: css.field }, [
        h('label', { class: css.label, for: id }, props.label),
        props.end === undefined ? control : h('div', { class: css.pathRow }, [control, props.end]),
        props.problem === undefined ? null : h('p', { id: noteId, class: css.problem }, props.problem),
      ])
    }
  },
})

/** One option of a {@link ChoiceField}. */
export interface ChoiceOption {
  readonly id: string
  readonly label: string
}

/** A heading and its options in a {@link ChoiceField}. */
export interface ChoiceGroup {
  readonly id: string
  readonly label: string
  readonly options: readonly ChoiceOption[]
}

/**
 * A labeled choice drawn as a text-field box that opens a Menu of options.
 */
export const ChoiceField = defineComponent({
  name: 'ImBotChoiceField',
  props: {
    label: { type: String, required: true },
    value: { type: String, required: true },
    groups: { type: Array as PropType<readonly ChoiceGroup[]>, required: true },
    placeholder: { type: String, required: true },
    onChange: { type: Function as PropType<(value: string) => void>, required: true },
    disabled: { type: Boolean, default: false },
  },
  setup(props) {
    const id = useId()
    const open = ref(false)
    const close = (): void => { open.value = false }
    const select = (next: string): void => {
      open.value = false
      props.onChange(next)
    }

    return () => {
      const chosen = props.groups.flatMap(group => group.options).find(option => option.id === props.value)
      const labeled = props.groups.length > 1 || props.groups.some(group => group.label !== '')
      const items: MenuEntry[] = props.groups.flatMap(group => [
        ...(labeled ? [{ type: 'label' as const, id: `label:${group.id}`, text: group.label }] : []),
        ...group.options.map(option => ({ id: option.id, label: option.label })),
      ])
      return h('div', { class: css.field }, [
        h('span', { class: css.label, id: `${id}-label` }, props.label),
        h(Menu, {
          open: open.value,
          onClose: close,
          portal: true,
          autoFocus: true,
          minWidthFromAnchor: true,
          listClassName: css.selectMenu,
          items,
          selectedId: props.value,
          onSelect: select,
          anchor: h(
            'button',
            {
              type: 'button',
              class: css.select,
              disabled: props.disabled,
              'aria-haspopup': 'menu',
              'aria-expanded': open.value,
              'aria-labelledby': `${id}-label ${id}-value`,
              onClick: () => { open.value = !open.value },
            },
            [
              h(
                'span',
                { id: `${id}-value`, class: clsx(css.selectValue, props.value === '' && css.selectPlaceholder) },
                props.value === '' ? props.placeholder : chosen?.label ?? props.value,
              ),
              h(IconChevronDownOutlineRegular, { size: 14, className: css.selectChevron, 'aria-hidden': 'true' }),
            ],
          ),
        }),
      ])
    }
  },
})

/** One card of a {@link ChoiceCards} group. */
export interface ChoiceCard<Value extends string> {
  readonly value: Value
  readonly title: string
  readonly description?: string | undefined
  readonly icon?: VNodeChild
}

/**
 * Mutually exclusive choices drawn as stacked cards.
 */
export function ChoiceCards<Value extends string>({ label, value, cards, onChange, autofocus = false }: {
  readonly label: string
  readonly value: Value
  readonly cards: readonly ChoiceCard<Value>[]
  readonly onChange: (value: Value) => void
  readonly autofocus?: boolean
}) {
  return h(
    'div',
    { class: css.choices, role: 'radiogroup', 'aria-label': label },
    cards.map(card =>
      h(
        'button',
        {
          key: card.value,
          type: 'button',
          role: 'radio',
          class: css.choice,
          'aria-checked': card.value === value,
          ...(autofocus && card.value === value ? { 'data-modal-autofocus': '' } : {}),
          onClick: () => { onChange(card.value) },
        },
        [
          card.icon === undefined ? null : h('span', { class: css.choiceIcon, 'aria-hidden': 'true' }, [card.icon]),
          h('span', { class: css.choiceText }, [
            h('span', { class: css.choiceTitle }, card.title),
            card.description === undefined ? null : h('span', { class: css.choiceDescription }, card.description),
          ]),
        ],
      ),
    ),
  )
}
