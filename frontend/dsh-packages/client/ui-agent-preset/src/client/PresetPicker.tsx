/** One preset chip: its trigger, the menu of selectable presets, the Toast for a refused selection, and the notice. */
import { computed, defineComponent, Fragment, h, shallowRef, watch, type VNodeChild } from 'vue'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import {
  IconAgentPresetOutlineRegular, IconChevronDownOutlineRegular, IconWarningOutlineRegular, Menu, Toast,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import { ComposerPresetNotice, type ComposerPresetNoticeProps } from './ComposerPresetNotice.tsx'
import type { AgentPresetSeatState } from './seat-store.ts'
import { presetDisplayText } from './locales.ts'
import { requiresCodingTools } from './settings-store.ts'
import css from './PresetPicker.module.css'

const REFUSAL_HOLD_MS = 8000

export interface PresetPickerClasses {
  readonly anchor?: string | undefined
  readonly trigger: string | undefined
  readonly icon: string | undefined
  readonly label: string | undefined
  readonly chevron: string | undefined
}

export interface PresetPickerProps extends PropsLocale<'settings.agentPreset'> {
  readonly state: AgentPresetSeatState
  readonly developerTools: boolean
  readonly select: (id: string) => Promise<string | undefined>
  readonly dismissRefusal: (error: AgentPresetSeatState['error']) => void
  readonly hint: string
  readonly triggerLabel?: string
  readonly side?: 'top' | 'bottom'
  readonly classes: PresetPickerClasses
  readonly label: VNodeChild
  readonly notice?: ComposerPresetNoticeProps | undefined
}

const RefusalToast = defineComponent((props: {
  readonly error: Exclude<AgentPresetSeatState['error'], string | null>
  readonly t: PresetPickerProps['t']
  readonly dismiss: (error: AgentPresetSeatState['error']) => void
}) => {
  return () => h(Toast, {
    text: props.t('switchRefused', { name: presetDisplayText(props.error.preset, props.t).name, reason: props.error.reason }),
    icon: h(IconWarningOutlineRegular),
    holdMs: REFUSAL_HOLD_MS,
    anchor: document.querySelector<HTMLElement>('[data-composer-card]'),
    onDone: () => { props.dismiss(props.error) },
  })
}, { props: ['error', 't', 'dismiss'], inheritAttrs: false })

export const PresetPicker = defineComponent((props: PresetPickerProps) => {
  const open = shallowRef(false)
  let toastSeq = 0
  const toast = shallowRef<{ seq: number; error: Exclude<AgentPresetSeatState['error'], string | null> } | null>(null)

  watch(
    () => props.state.error,
    (err) => {
      if (err !== null && typeof err === 'object') {
        toastSeq += 1
        toast.value = { seq: toastSeq, error: err }
      } else {
        toast.value = null
      }
    },
    { immediate: true },
  )

  const options = computed(() =>
    props.state.options.filter(option => props.developerTools || !requiresCodingTools(option)),
  )

  watch(
    () => [props.developerTools, options.value.length],
    () => { open.value = false },
  )

  const closeMenu = (): void => { open.value = false }
  const selectPreset = (id: string): void => {
    open.value = false
    void props.select(id)
  }

  return () => {
    const ready = props.state.options.length > 0 && props.state.current !== ''
    const menuOpen = open.value && options.value.length > 0
    return h(Fragment, null, [
      ready
        ? h(Menu, {
            open: menuOpen,
            onClose: closeMenu,
            items: options.value.map((option) => {
              const text = presetDisplayText(option, props.t)
              return {
                id: option.id,
                label: h('span', { class: css.item }, [
                  h('span', { class: css.itemName }, text.name),
                  h('span', { class: css.itemDesc }, text.description ?? props.t('noDescription')),
                ]),
              }
            }),
            selectedId: props.state.current,
            onSelect: selectPreset,
            align: 'start',
            ...props.side === undefined ? {} : { side: props.side },
            portal: true,
            ...props.classes.anchor === undefined ? {} : { className: props.classes.anchor },
            anchor: h(Fragment, null, [
              h('button', {
                type: 'button',
                class: props.classes.trigger,
                'aria-haspopup': 'menu',
                'aria-expanded': menuOpen,
                ...props.triggerLabel === undefined ? {} : { 'aria-label': props.triggerLabel },
                title: (typeof props.state.error === 'object' ? props.state.error?.reason : props.state.error) ?? props.hint,
                disabled: props.state.busy || options.value.length === 0,
                onClick: () => { open.value = !open.value },
              }, [
                h(IconAgentPresetOutlineRegular, { class: props.classes.icon }),
                h('span', { class: props.classes.label }, [props.label]),
                h(IconChevronDownOutlineRegular, { class: props.classes.chevron }),
              ]),
              !menuOpen && props.notice !== undefined ? h(ComposerPresetNotice, { ...props.notice }) : null,
            ]),
          })
        : null,
      toast.value !== null ? h(RefusalToast, { key: toast.value.seq, error: toast.value.error, t: props.t, dismiss: props.dismissRefusal }) : null,
    ])
  }
}, {
  props: ['state', 'developerTools', 'select', 'dismissRefusal', 'hint', 'triggerLabel', 'side', 'classes', 'label', 'notice', 't'],
  inheritAttrs: false,
})
