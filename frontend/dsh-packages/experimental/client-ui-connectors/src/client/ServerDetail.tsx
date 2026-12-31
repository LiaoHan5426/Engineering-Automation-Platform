/**
 * A custom MCP server's page: why it did not start, its account, form, connection test, and removal.
 */
import { defineComponent, Fragment, h, ref, watch } from 'vue'
import type { PropType, VNodeChild } from 'vue'
import {
  Button, Checkbox, IconPlusOutlineRegular, IconTrashOutlineRegular, Input, Modal, RiskConfirmation, SegmentedControl, Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { Translate } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { JsonValue } from '@deepseek-ai/dsh-util-values'
import type { ProbeState } from './custom-servers-store.ts'
import type { ConnectorsLocaleKey } from './locales.ts'
import { validateDraft, type AuthKind, type DraftRow, type ServerDraft, type Transport } from '../server-form.ts'
import type { CustomServerStatus } from '../types.ts'
import css from './CustomServers.module.css'

type T = Translate<ConnectorsLocaleKey>

function probeText(probe: ProbeState, t: T): string {
  switch (probe.status) {
    case 'running': return t('custom.probing')
    case 'passed': return t('custom.probePassed', { count: String(probe.tools) })
    case 'failed': return t('custom.probeFailed', { message: probe.message })
  }
}

function useRowKeys(initialLength: number) {
  let next = initialLength
  const keys = ref<number[]>(Array.from({ length: initialLength }, (_, index) => index))
  const add = (): void => {
    keys.value = [...keys.value, next]
    next += 1
  }
  const remove = (index: number): void => {
    keys.value = keys.value.filter((_, at) => at !== index)
  }
  return { keys, add, remove }
}

function renderField({ label, value, disabled, type, placeholder, onChange }: {
  readonly label: string
  readonly value: string
  readonly disabled?: boolean | undefined
  readonly type?: string | undefined
  readonly placeholder?: string | undefined
  readonly onChange: (value: string) => void
}) {
  return h('label', { class: css.field }, [
    h('span', { class: css.label }, label),
    h(Input, {
      value,
      disabled,
      type,
      placeholder,
      onInput: (event: Event) => { onChange((event.target as HTMLInputElement).value) },
    }),
  ])
}

const Rows = defineComponent({
  name: 'ServerDraftRows',
  props: {
    label: { type: String, required: true },
    addLabel: { type: String, required: true },
    rows: { type: Array as PropType<readonly DraftRow[]>, required: true },
    t: { type: Function as PropType<T>, required: true },
    onChange: { type: Function as PropType<(rows: readonly DraftRow[]) => void>, required: true },
  },
  setup(props) {
    const { keys, add, remove } = useRowKeys(props.rows.length)
    const update = (index: number, change: Partial<DraftRow>): void => {
      props.onChange(props.rows.map((row, at) => at === index ? { ...row, ...change } : row))
    }
    const addRow = (): void => {
      add()
      props.onChange([...props.rows, { key: '', value: '', secret: false }])
    }
    const removeRow = (index: number): void => {
      remove(index)
      props.onChange(props.rows.filter((_, at) => at !== index))
    }
    return () =>
      h('fieldset', { class: css.rows }, [
        h('legend', { class: css.label }, props.label),
        props.rows.map((row, index) =>
          h('div', { key: keys.value[index], class: css.row }, [
            h(Input, {
              'aria-label': props.t('form.rowKey'),
              placeholder: props.t('form.rowKey'),
              value: row.key,
              onInput: (event: Event) => { update(index, { key: (event.target as HTMLInputElement).value }) },
            }),
            h(Input, {
              'aria-label': props.t('form.rowValue'),
              type: row.secret ? 'password' : 'text',
              value: row.value,
              placeholder: row.secret && row.ref !== undefined ? props.t('form.storedSecret') : props.t('form.rowValue'),
              onInput: (event: Event) => { update(index, { value: (event.target as HTMLInputElement).value }) },
            }),
            h(Checkbox, {
              checked: row.secret,
              label: props.t('form.rowSecret'),
              onChange: (secret: boolean) => { update(index, { secret, value: '', ref: undefined }) },
            }),
            h(Button, { variant: 'ghost', size: 'sm', 'aria-label': props.t('form.removeRow'), onClick: () => { removeRow(index) } }, { default: () => '×' }),
          ]),
        ),
        h(
          Button,
          { variant: 'ghost', size: 'sm', className: css.add, icon: h(IconPlusOutlineRegular, { size: 13 }), onClick: addRow },
          { default: () => props.addLabel },
        ),
      ])
  },
})

const Args = defineComponent({
  name: 'ServerDraftArgs',
  props: {
    args: { type: Array as PropType<readonly string[]>, required: true },
    t: { type: Function as PropType<T>, required: true },
    onChange: { type: Function as PropType<(args: readonly string[]) => void>, required: true },
  },
  setup(props) {
    const { keys, add, remove } = useRowKeys(props.args.length)
    const addArg = (): void => {
      add()
      props.onChange([...props.args, ''])
    }
    const removeArg = (index: number): void => {
      remove(index)
      props.onChange(props.args.filter((_, at) => at !== index))
    }
    return () =>
      h('fieldset', { class: css.rows }, [
        h('legend', { class: css.label }, props.t('form.args')),
        props.args.map((arg, index) =>
          h('div', { key: keys.value[index], class: css.argRow }, [
            h(Input, {
              'aria-label': props.t('form.argLabel', { index: String(index + 1) }),
              value: arg,
              onInput: (event: Event) => {
                const value = (event.target as HTMLInputElement).value
                props.onChange(props.args.map((item, at) => at === index ? value : item))
              },
            }),
            h(Button, { variant: 'ghost', size: 'sm', 'aria-label': props.t('form.removeRow'), onClick: () => { removeArg(index) } }, { default: () => '×' }),
          ]),
        ),
        h(
          Button,
          { variant: 'ghost', size: 'sm', className: css.add, icon: h(IconPlusOutlineRegular, { size: 13 }), onClick: addArg },
          { default: () => props.t('form.addArg') },
        ),
      ])
  },
})

/**
 * Edit a draft on the server's page.
 */
export const ServerDetail = defineComponent({
  name: 'ServerDetail',
  props: {
    initial: { type: Object as PropType<ServerDraft>, required: true },
    revision: { type: String, required: true },
    status: { type: Object as PropType<CustomServerStatus | undefined>, default: undefined },
    entry: { type: Object as PropType<Readonly<Record<string, JsonValue>> | undefined>, default: undefined },
    taken: { type: Array as PropType<readonly string[]>, required: true },
    saving: { type: Boolean, required: true },
    t: { type: Function as PropType<T>, required: true },
    account: { type: null as unknown as PropType<VNodeChild>, default: null },
    probe: { type: Object as PropType<ProbeState | undefined>, default: undefined },
    onProbe: { type: Function as PropType<(() => void) | undefined>, default: undefined },
    onDelete: { type: Function as PropType<(() => void) | undefined>, default: undefined },
    onSave: { type: Function as PropType<(draft: ServerDraft) => void>, required: true },
  },
  setup(props) {
    const draft = ref<ServerDraft>(props.initial)
    const submitted = ref(false)
    const confirming = ref(false)
    const acknowledged = ref(false)
    const removing = ref(false)

    const cancelSave = (): void => {
      confirming.value = false
      acknowledged.value = false
    }
    watch([() => props.revision, () => props.saving, () => props.status?.state], cancelSave, { flush: 'sync' })

    const set = (change: Partial<ServerDraft>): void => {
      cancelSave()
      draft.value = { ...draft.value, ...change }
    }

    return () => {
      const current = draft.value
      const isNew = props.status === undefined
      const problems = validateDraft(current, props.taken, props.entry)
      const changed = JSON.stringify(current) !== JSON.stringify(props.initial)
      const result = props.probe === undefined ? undefined : probeText(props.probe, props.t)

      const submit = (): void => {
        submitted.value = true
        if (props.saving || current !== draft.value || problems.length > 0) return
        if (current.transport === 'stdio' && props.status?.state !== 'off') {
          acknowledged.value = false
          confirming.value = true
          return
        }
        props.onSave(current)
      }
      const confirmSave = (): void => {
        if (!confirming.value || !acknowledged.value || props.saving || current !== draft.value || problems.length > 0) return
        cancelSave()
        props.onSave(current)
      }
      const confirmRemoval = (): void => {
        if (props.onDelete === undefined) return
        removing.value = false
        props.onDelete()
      }

      const tokenPlaceholder = current.tokenRef === undefined ? undefined : props.t('form.storedSecret')

      return h('div', { class: css.detail, 'data-custom-server-page': isNew ? '' : props.initial.name }, [
        h('h3', { class: css.detailTitle }, isNew ? props.t('form.addTitle') : props.t('form.editTitle', { name: props.initial.name })),
        props.status?.state === 'failed'
          ? h('p', { class: css.failure }, props.t('custom.failed', { message: props.status.error }))
          : null,
        props.account,
        h('div', { class: css.form }, [
          renderField({
            label: props.t('form.name'),
            value: current.name,
            disabled: !isNew,
            onChange: name => { set({ name }) },
          }),
          h('div', { class: css.field }, [
            h('span', { class: css.label }, props.t('form.transport')),
            h(SegmentedControl<Transport>, {
              id: 'connectors-server-transport',
              className: css.segments,
              label: props.t('form.transport'),
              value: current.transport,
              options: [
                { value: 'stdio', label: props.t('form.stdio') },
                { value: 'streamable-http', label: props.t('form.remote') },
              ],
              onChange: (transport: Transport) => { set({ transport }) },
            }),
          ]),
          current.transport === 'stdio'
            ? h(Fragment, null, [
              renderField({ label: props.t('form.command'), value: current.command, onChange: command => { set({ command }) } }),
              h(Args, { args: current.args, t: props.t, onChange: args => { set({ args }) } }),
              h(Rows, { label: props.t('form.env'), addLabel: props.t('form.addEnv'), rows: current.env, t: props.t, onChange: env => { set({ env }) } }),
              renderField({ label: props.t('form.cwd'), value: current.cwd, onChange: cwd => { set({ cwd }) } }),
            ])
            : h(Fragment, null, [
              renderField({
                label: props.t('form.url'),
                value: current.url,
                placeholder: props.t('form.urlPlaceholder'),
                onChange: url => { set({ url }) },
              }),
              h('div', { class: css.field }, [
                h('span', { class: css.label }, props.t('form.auth')),
                h(SegmentedControl<AuthKind>, {
                  id: 'connectors-server-auth',
                  className: css.segments,
                  label: props.t('form.auth'),
                  value: current.auth,
                  options: [
                    { value: 'none', label: props.t('form.authNone') },
                    { value: 'token', label: props.t('form.authToken') },
                    { value: 'oauth', label: props.t('form.authOAuth') },
                  ],
                  onChange: (auth: AuthKind) => { set({ auth }) },
                }),
              ]),
              current.auth === 'token'
                ? renderField({
                  label: props.t('form.token'),
                  value: current.token,
                  type: 'password',
                  placeholder: tokenPlaceholder,
                  onChange: token => { set({ token }) },
                })
                : null,
              current.auth === 'oauth'
                ? h(Fragment, null, [
                  renderField({ label: props.t('form.clientId'), value: current.clientId, onChange: clientId => { set({ clientId }) } }),
                  renderField({ label: props.t('form.scope'), value: current.scope, onChange: scope => { set({ scope }) } }),
                ])
                : null,
              h(Rows, {
                label: props.t('form.headers'),
                addLabel: props.t('form.addHeader'),
                rows: current.headers,
                t: props.t,
                onChange: headers => { set({ headers }) },
              }),
            ]),
          submitted.value && problems.length > 0
            ? h('ul', { class: css.problems, role: 'alert' }, problems.map(problem => h('li', { key: problem }, props.t(`problem.${problem}`))))
            : null,
        ]),
        h('div', { class: css.footer }, [
          props.onDelete === undefined
            ? null
            : h(
              Tooltip,
              { label: props.t('custom.remove'), side: 'top', delayMs: 500, focusDelayMs: 500, portal: true },
              {
                default: () =>
                  h(
                    Button,
                    {
                      variant: 'outline',
                      className: `${css.footerAction} ${css.iconAction} ${css.danger}`,
                      'aria-label': props.t('custom.remove'),
                      icon: h(IconTrashOutlineRegular, { size: 14 }),
                      onClick: () => { removing.value = true },
                    },
                    { default: () => h('span', { class: css.footerLabel }, props.t('custom.remove')) },
                  ),
              },
            ),
          h('div', { class: css.footerEnd }, [
            result === undefined
              ? null
              : h(
                Tooltip,
                { label: result, side: 'top', delayMs: 200, maxWidth: 320, portal: true, onlyWhenClipped: true, openOnClick: true },
                { default: () => h('span', { class: css.probe }, result) },
              ),
            props.onProbe === undefined
              ? null
              : h(
                Button,
                {
                  variant: 'outline',
                  className: css.footerAction,
                  'aria-label': props.t('custom.probe'),
                  disabled: changed || props.probe?.status === 'running',
                  onClick: props.onProbe,
                },
                {
                  default: () => [
                    h('span', { class: css.footerLabel }, props.t('custom.probe')),
                    h('span', { class: css.footerShortLabel }, props.t('custom.probeShort')),
                  ],
                },
              ),
            h(Button, { variant: 'primary', className: css.footerAction, disabled: props.saving, onClick: submit }, { default: () => props.t('form.save') }),
          ]),
        ]),
        h(RiskConfirmation, {
          open: confirming.value,
          title: props.t('stdio.title'),
          description: props.t('stdio.body', { command: current.command.trim() }),
          acknowledgeLabel: props.t('stdio.acknowledge'),
          cancelLabel: props.t('form.cancel'),
          closeLabel: props.t('close'),
          confirmLabel: props.t('stdio.confirm'),
          acknowledged: acknowledged.value,
          onAcknowledgedChange: (val: boolean) => { acknowledged.value = val },
          onCancel: cancelSave,
          onConfirm: confirmSave,
        }),
        props.onDelete !== undefined && removing.value
          ? h(
            Modal,
            {
              open: true,
              title: props.t('custom.removeTitle', { name: props.initial.name }),
              closeLabel: props.t('close'),
              onClose: () => { removing.value = false },
            },
            {
              default: () => h('p', null, props.t('custom.removeBody')),
              footer: () =>
                h(Fragment, null, [
                  h(Button, { variant: 'ghost', onClick: () => { removing.value = false } }, { default: () => props.t('form.cancel') }),
                  h(
                    Button,
                    { variant: 'primary', className: css.dangerButton, 'data-modal-autofocus': '', onClick: confirmRemoval },
                    { default: () => props.t('custom.remove') },
                  ),
                ]),
            },
          )
          : null,
      ])
    }
  },
})
