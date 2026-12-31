/** A provider row's page on the Plugins page: the hosts the provider serves, each with its sign-in state. */
import { computed, defineComponent, h, ref, useId, watch } from 'vue'
import type { PropType } from 'vue'
import {
  Button, IconRefreshOutlineRegular, IconTrashOutlineRegular, SettingsForm, StateDot, Tooltip, type StateDotState,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { assertNever } from '@deepseek-ai/dsh-util-values'
import type { ForgePanelKey, NS } from './locales.ts'
import { CopyCommandButton } from './CopyCommandButton.tsx'
import type { HostFormActions, HostFormState, HostProblem } from './host-settings-form.ts'
import type { HostSignIn } from './host-sign-in.ts'
import { GITHUB_TOOL, GITLAB_TOOL, toolMissingText } from './forge-tools.ts'
import { rowFormLabels } from './row-form-labels.ts'
import type { StreamSnapshot } from './source.ts'
import css from './HostSettings.module.css'

export type HostForge = 'github' | 'gitlab'

export interface HostSettingsInjected extends HostFormActions {
  readonly hooks: {
    readonly hostForm: SnapshotStore<HostFormState>
    readonly signIn: SnapshotStore<ReadonlyMap<string, HostSignIn>>
    readonly providerHosts: HostObservable<StreamSnapshot<ReadonlyMap<string, readonly string[]>>>
  }
  readonly forge: HostForge
  readonly checkSignIn: (hosts: readonly string[], visibly: boolean) => void
  readonly copyCommand: (command: string) => void
}

export type HostSettingsProps = PropsRuntime<'plugins.row.config'> & PropsLocale<typeof NS> & InjectFace<HostSettingsInjected>

type Translate = HostSettingsProps['t']

interface ForgeCopy {
  readonly noun: ForgePanelKey
  readonly cli: string
  readonly example: string
  readonly taken: ForgePanelKey
}

const FORGES: Record<HostForge, ForgeCopy> = {
  github: { noun: 'noun.pullRequest', cli: GITHUB_TOOL.command, example: 'github.example.com', taken: 'hosts.taken.gitlab' },
  gitlab: { noun: 'noun.mergeRequest', cli: GITLAB_TOOL.command, example: 'gitlab.example.com', taken: 'hosts.taken.github' },
}

const STATES: Record<HostSignIn['state'], { readonly dot: StateDotState; readonly key: ForgePanelKey }> = {
  ready: { dot: 'done', key: 'hosts.state.ready' },
  unauthenticated: { dot: 'warning', key: 'hosts.state.unauthenticated' },
  'tool-missing': { dot: 'error', key: 'hosts.state.unavailable' },
  unavailable: { dot: 'error', key: 'hosts.state.unavailable' },
  checking: { dot: 'ongoing', key: 'hosts.state.checking' },
}

const CHECKING: HostSignIn = { state: 'checking' }

function problemText(problem: HostProblem, forge: HostForge, t: Translate): string {
  switch (problem.kind) {
    case 'invalid': return t('hosts.invalid', { example: FORGES[forge].example })
    case 'duplicate': return t('hosts.duplicate', { host: problem.host })
    case 'taken': return t(FORGES[forge].taken, { host: problem.host })
    default: return assertNever(problem, 'HostProblem')
  }
}

function reasonOf(signIn: HostSignIn | undefined, forge: HostForge, t: Translate): string | null {
  if (signIn === undefined || signIn.state === 'checking' || signIn.state === 'ready') return null
  if (signIn.state === 'tool-missing') return toolMissingText(t, forge, signIn.message ?? '')
  return signIn.message
}

function renderHostRow({ host, forge, signIn, removable, automatic, disabled, onRemove, onCopy, t }: {
  readonly host: string
  readonly forge: HostForge
  readonly signIn: HostSignIn | undefined
  readonly removable: boolean
  readonly automatic: boolean
  readonly disabled: boolean
  readonly onRemove: (host: string) => void
  readonly onCopy: (command: string) => void
  readonly t: Translate
}) {
  const command = signIn?.state === 'unauthenticated' ? signIn.signIn?.command : undefined
  const reason = command === undefined ? reasonOf(signIn, forge, t) : null
  const kept = automatic ? t('hosts.signedIn', { cli: FORGES[forge].cli }) : t('hosts.keepOne')
  return h('li', { key: host, class: css.host, 'data-forge-host': host }, [
    h('div', { class: css.row }, [
      h('span', { class: css.name }, host),
      signIn === undefined
        ? h('span', { class: css.unsaved }, t('hosts.state.unsaved'))
        : h('span', { class: css.state, 'data-state': signIn.state }, [
          h(StateDot, { state: STATES[signIn.state].dot }),
          t(STATES[signIn.state].key),
        ]),
      h(
        Tooltip,
        { label: removable ? t('hosts.remove', { host }) : kept, side: 'bottom', delayMs: 500, openOnClick: !removable },
        {
          default: () =>
            h(
              'button',
              {
                type: 'button',
                class: css.iconButton,
                'aria-label': t('hosts.remove', { host }),
                'aria-disabled': removable ? undefined : true,
                disabled,
                onClick: () => { if (removable) onRemove(host) },
              },
              [h(IconTrashOutlineRegular, { size: 14 })],
            ),
        },
      ),
    ]),
    command !== undefined
      ? h('div', { class: css.command }, [
        h('code', { class: css.commandText }, command),
        CopyCommandButton({
          command,
          copyText: onCopy,
          label: t('signin.copyShort'),
          ariaLabel: t('signin.copy'),
          variant: 'ghost',
        }),
      ])
      : null,
    reason !== null && reason !== '' ? h('p', { class: css.reason }, reason) : null,
  ])
}

/**
 * Render a provider row's configuration.
 */
export const HostSettings = defineComponent({
  name: 'ForgeHostSettings',
  props: {
    t: { type: Function as PropType<HostSettingsProps['t']>, required: true },
    forge: { type: String as PropType<HostForge>, required: true },
    view: { type: String as PropType<HostSettingsProps['view']>, required: true },
    add: { type: Function as PropType<HostSettingsProps['add']>, required: true },
    remove: { type: Function as PropType<HostSettingsProps['remove']>, required: true },
    save: { type: Function as PropType<HostSettingsProps['save']>, required: true },
    discard: { type: Function as PropType<HostSettingsProps['discard']>, required: true },
    useHostForm: { type: Function as PropType<HostSettingsProps['useHostForm']>, required: true },
    useSignIn: { type: Function as PropType<HostSettingsProps['useSignIn']>, required: true },
    useProviderHosts: { type: Function as PropType<HostSettingsProps['useProviderHosts']>, required: true },
    checkSignIn: { type: Function as PropType<HostSettingsProps['checkSignIn']>, required: true },
    copyCommand: { type: Function as PropType<HostSettingsProps['copyCommand']>, required: true },
  },
  setup(props) {
    const labelId = useId()
    const messageId = useId()
    const state = props.useHostForm(value => value)
    const signIn = props.useSignIn(value => value)
    const served = props.useProviderHosts(snapshot => snapshot.state.get(props.forge))
    const automatic = computed(() => {
      const named = new Set([...state.value.saved, ...state.value.draft].map(host => host.toLowerCase()))
      return (served.value ?? []).filter(host => !named.has(host))
    })
    const listed = computed(() => [...state.value.saved, ...automatic.value])
    const text = ref('')
    const problem = ref<HostProblem>()

    watch(
      () => [props.view === 'page' && state.value.available, listed.value.join('\n')] as const,
      ([shown], _prev, onCleanup) => {
        if (!shown) return
        const again = (): void => { props.checkSignIn(listed.value, false) }
        again()
        window.addEventListener('focus', again)
        onCleanup(() => { window.removeEventListener('focus', again) })
      },
      { immediate: true },
    )

    const add = (): void => {
      const refused = props.add(text.value)
      problem.value = refused
      if (refused === undefined) text.value = ''
    }

    return () => {
      if (props.view === 'summary') return props.t('hosts.title')
      const current = state.value
      const disabled = !current.writable || current.saving
      return h(
        SettingsForm,
        { labels: rowFormLabels(props.t, 'hosts.unavailable'), state: current, onSave: props.save, onDiscard: props.discard },
        {
          default: () =>
            h('div', { class: css.field }, [
              h('div', { class: css.head }, [
                h('span', { class: css.label, id: labelId }, props.t('hosts.title')),
                h(
                  Tooltip,
                  { label: props.t('hosts.recheck'), side: 'bottom', delayMs: 500 },
                  {
                    default: () =>
                      h(
                        'button',
                        {
                          type: 'button',
                          class: css.iconButton,
                          'aria-label': props.t('hosts.recheck'),
                          onClick: () => { props.checkSignIn(listed.value, true) },
                        },
                        [h(IconRefreshOutlineRegular, { size: 14 })],
                      ),
                  },
                ),
              ]),
              h('ul', { class: css.hosts, 'aria-labelledby': labelId }, [
                ...current.draft.map(host =>
                  renderHostRow({
                    host,
                    forge: props.forge,
                    signIn: current.saved.includes(host) ? signIn.value.get(host) ?? CHECKING : undefined,
                    removable: current.draft.length > 1,
                    automatic: false,
                    disabled,
                    onRemove: props.remove,
                    onCopy: props.copyCommand,
                    t: props.t,
                  }),
                ),
                ...automatic.value.map(host =>
                  renderHostRow({
                    host,
                    forge: props.forge,
                    signIn: signIn.value.get(host) ?? CHECKING,
                    removable: false,
                    automatic: true,
                    disabled,
                    onRemove: props.remove,
                    onCopy: props.copyCommand,
                    t: props.t,
                  }),
                ),
              ]),
              h('div', { class: css.addRow }, [
                h('input', {
                  class: css.input,
                  type: 'text',
                  value: text.value,
                  placeholder: FORGES[props.forge].example,
                  'aria-label': props.t('hosts.addLabel'),
                  'aria-invalid': problem.value === undefined ? undefined : true,
                  'aria-describedby': messageId,
                  disabled,
                  autocomplete: 'off',
                  autocapitalize: 'none',
                  spellcheck: false,
                  onInput: (event: Event) => {
                    text.value = (event.target as HTMLInputElement).value
                    problem.value = undefined
                  },
                  onKeydown: (event: KeyboardEvent) => {
                    if (event.key !== 'Enter' || event.isComposing) return
                    event.preventDefault()
                    add()
                  },
                }),
                h(
                  Button,
                  { variant: 'outline', className: css.add ?? '', disabled: disabled || text.value.trim() === '', onClick: add },
                  { default: () => props.t('hosts.add') },
                ),
              ]),
              problem.value === undefined
                ? h('p', { id: messageId, class: css.hint }, props.t('hosts.hint', { noun: props.t(FORGES[props.forge].noun), cli: FORGES[props.forge].cli }))
                : h('p', { id: messageId, class: css.invalid, role: 'alert' }, problemText(problem.value, props.forge, props.t)),
            ]),
        },
      )
    }
  },
})
