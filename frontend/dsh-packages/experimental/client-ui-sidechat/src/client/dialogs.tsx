/** Rename and stop-and-archive dialogs owned by the side conversation plugin. */
import { defineComponent, Fragment, h, ref } from 'vue'
import type { PropType } from 'vue'
import type { SessionActivity } from '@deepseek-ai/dsh-api-workspace-controller/client'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SidechatArchiveConfirm, SidechatRenameTarget } from './control.ts'
import type { NS } from './locales.ts'
import css from './views.module.css'

type Translate = PropsLocale<typeof NS>['t']

function useDialogSubmit(onClose: () => void) {
  const busy = ref(false)
  const error = ref<string | null>(null)
  const close = (): void => {
    if (!busy.value) onClose()
  }
  const run = (work: () => Promise<void>): void => {
    busy.value = true
    error.value = null
    work().then(
      () => {
        busy.value = false
        onClose()
      },
      (reason: unknown) => {
        busy.value = false
        error.value = reason instanceof Error ? reason.message : String(reason)
      },
    )
  }
  const clearError = (): void => {
    error.value = null
  }
  return { busy, error, clearError, close, run }
}

/**
 * Modal form that edits a side conversation's title and submits through `session.rename`.
 */
export const SidechatRenameModal = defineComponent({
  name: 'SidechatRenameModal',
  props: {
    target: { type: Object as PropType<SidechatRenameTarget>, required: true },
    onRename: { type: Function as PropType<(sessionId: SessionId, title: string) => Promise<void>>, required: true },
    onClose: { type: Function as PropType<() => void>, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    const draft = ref(props.target.title)
    const composing = ref(false)
    const { busy, error, clearError, close, run } = useDialogSubmit(() => { props.onClose() })

    const submit = (): void => {
      const trimmed = draft.value.trim()
      if (!busy.value && trimmed !== '') {
        run(() => props.onRename(props.target.sessionId, trimmed))
      }
    }

    return () => {
      const trimmed = draft.value.trim()
      const disabled = busy.value || trimmed === ''
      return h(
        Modal,
        {
          open: true,
          onClose: close,
          closeLabel: props.t('close'),
          title: props.t('rename.title'),
        },
        {
          default: () => [
            h('input', {
              class: css.dialogInput,
              value: draft.value,
              'aria-label': props.t('rename.field'),
              'data-modal-autofocus': '',
              disabled: busy.value,
              onFocus: (event: FocusEvent) => { (event.target as HTMLInputElement).select() },
              onInput: (event: Event) => {
                draft.value = (event.target as HTMLInputElement).value
                clearError()
              },
              onCompositionstart: () => { composing.value = true },
              onCompositionend: () => { composing.value = false },
              onKeydown: (event: KeyboardEvent) => {
                if (event.key === 'Enter' && !composing.value && !event.isComposing) {
                  event.preventDefault()
                  submit()
                }
              },
            }),
            error.value !== null ? h('div', { class: css.dialogError, role: 'alert' }, error.value) : null,
          ],
          footer: () =>
            h(Fragment, null, [
              h(Button, { variant: 'outline', disabled: busy.value, onClick: close }, { default: () => props.t('cancel') }),
              h(Button, { variant: 'primary', disabled, onClick: submit }, { default: () => props.t('menu.rename') }),
            ]),
        },
      )
    }
  },
})

function formatActivity(entry: SessionActivity, t: Translate): string {
  const items = entry.items ?? []
  const n = items.length
  const names = items.map(item => item.label ?? item.id).join(t('archive.confirm.listSeparator'))
  const plural = n === 1 ? 'one' : 'other'
  const kind: string = entry.kind
  switch (kind) {
    case 'turn': return t('archive.confirm.turn')
    case 'subagent': return t(`archive.confirm.subagents.${plural}`, { n, names })
    case 'job': return t(`archive.confirm.jobs.${plural}`, { n, names })
    case 'schedule': return t(`archive.confirm.schedules.${plural}`, { n, names })
    default: return t(`archive.confirm.other.${plural}`, { kind, n })
  }
}

/**
 * Modal confirmation listing running work that archiving a side conversation will stop.
 */
export const SidechatArchiveModal = defineComponent({
  name: 'SidechatArchiveModal',
  props: {
    target: { type: Object as PropType<SidechatArchiveConfirm>, required: true },
    onConfirm: { type: Function as PropType<(sessionId: SessionId) => Promise<void>>, required: true },
    onClose: { type: Function as PropType<() => void>, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    const { busy, error, close, run } = useDialogSubmit(() => { props.onClose() })
    const confirm = (): void => {
      run(() => props.onConfirm(props.target.sessionId))
    }

    return () =>
      h(
        Modal,
        {
          open: true,
          title: props.t('archive.confirm.title'),
          description: props.t('archive.confirm.desc', { title: props.target.displayTitle }),
          closeLabel: props.t('close'),
          onClose: close,
        },
        {
          default: () => [
            h(
              'ul',
              { class: css.activityList, 'aria-label': props.t('archive.confirm.activity') },
              props.target.activity.map((entry, index) =>
                h('li', { key: `${entry.kind}-${String(index)}` }, formatActivity(entry, props.t)),
              ),
            ),
            busy.value ? h('div', { class: css.dialogStatus, role: 'status' }, props.t('archive.confirm.pending')) : null,
            error.value !== null ? h('div', { class: css.dialogError, role: 'alert' }, error.value) : null,
          ],
          footer: () =>
            h(Fragment, null, [
              h(Button, { variant: 'outline', disabled: busy.value, onClick: close }, { default: () => props.t('cancel') }),
              h(Button, { variant: 'outline', class: css.dangerAction, disabled: busy.value, onClick: confirm }, { default: () => props.t('archive.confirm.action') }),
            ]),
        },
      )
  },
})
