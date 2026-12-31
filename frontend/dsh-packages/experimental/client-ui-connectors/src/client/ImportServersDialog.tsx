/**
 * The import dialog: servers found in Codex and Claude Code configs, picks, local-command risk confirmation, and outcomes.
 */
import { defineComponent, Fragment, h, nextTick, ref, useId, watch } from 'vue'
import type { PropType, VNodeChild } from 'vue'
import {
  Button, Checkbox, Modal, RiskConfirmation, StateDot, Tag, Tooltip, focusWithoutRing, type StateDotState,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { Translate } from '@deepseek-ai/dsh-client-ui-slots/client'
import { assertNever } from '@deepseek-ai/dsh-util-values'
import type { ImportPreview, OpenImportState } from './import-store.ts'
import type { ConnectorsLocaleKey } from './locales.ts'
import { credentialRef } from '../server-form.ts'
import type { ImportBlock, ImportItem, ImportPick, ImportResult, ImportSource, ImportSourceKind } from '../types.ts'
import shared from './CustomServers.module.css'
import css from './ImportServers.module.css'
import { SourceSwitch } from './SourceSwitch.ts'

type T = Translate<ConnectorsLocaleKey>

const TABS = 'connectors-import-source'

interface Choice {
  readonly scan: number
  readonly picked: ReadonlySet<string>
  readonly risk: boolean | undefined
}

interface RowTag {
  readonly key: string
  readonly text: string
  readonly hint: string
}

interface PreviewView {
  readonly importable: readonly ImportItem[]
  readonly clashes: ReadonlySet<string>
  readonly current: Choice
  readonly picks: readonly ImportItem[]
  readonly commands: readonly string[]
}

function folderOf(path: string): string {
  return path.split(/[\\/]/).filter(part => part !== '').at(-1) ?? path
}

function groupsOf(servers: readonly ImportItem[]): readonly (readonly [project: string | undefined, items: readonly ImportItem[]])[] {
  const groups = new Map<string | undefined, ImportItem[]>()
  for (const item of servers) groups.set(item.project, [...groups.get(item.project) ?? [], item])
  return [...groups]
}

function nameKey(item: ImportItem): string {
  return credentialRef(item.name, '')
}

function defaultPicks(items: readonly ImportItem[]): ReadonlySet<string> {
  const names = new Set<string>()
  const picked = new Set<string>()
  for (const item of items) {
    if (item.blocked !== undefined || item.project !== undefined || item.disabled || names.has(nameKey(item))) continue
    names.add(nameKey(item))
    picked.add(item.id)
  }
  return picked
}

function toggled(choice: Choice, items: readonly ImportItem[], item: ImportItem, checked: boolean): Choice {
  const picked = new Set(choice.picked)
  if (checked) {
    for (const other of items) if (nameKey(other) === nameKey(item)) picked.delete(other.id)
    picked.add(item.id)
  } else {
    picked.delete(item.id)
  }
  return { ...choice, picked }
}

function serversOf(sources: readonly ImportSource[]): readonly ImportItem[] {
  return sources.flatMap(source => source.state === 'read' ? source.servers : [])
}

function viewOf(state: ImportPreview, choice: Choice | undefined): PreviewView {
  const items = serversOf(state.sources)
  const importable = items.filter(item => item.blocked === undefined)
  const names = importable.map(nameKey)
  const clashes = new Set(names.filter((name, index) => names.indexOf(name) !== index))
  const current = choice?.scan === state.scan ? choice : { scan: state.scan, picked: defaultPicks(items), risk: undefined }
  const picks = importable.filter(item => current.picked.has(item.id))
  return { importable, clashes, current, picks, commands: picks.flatMap(item => item.command ?? []) }
}

function picksOf(items: readonly ImportItem[]): ImportPick[] {
  return items.map(({ id, digest }) => ({ id, digest }))
}

function reasonOf(block: ImportBlock, t: T): string {
  if (block.kind !== 'draft') return t(`import.blocked.${block.kind}`, 'detail' in block ? { detail: block.detail } : undefined)
  return [t('import.blocked.draft'), ...block.problems.map(problem => t(`problem.${problem}`))].join('\n')
}

function tagsOf(item: ImportItem, clash: boolean, t: T): readonly RowTag[] {
  if (item.blocked !== undefined) return [{ key: 'blocked', text: t('import.tag.blocked'), hint: reasonOf(item.blocked, t) }]
  return [
    ...item.disabled ? [{ key: 'disabled', text: t('import.tag.disabled'), hint: t('import.disabled') }] : [],
    ...clash ? [{ key: 'same-name', text: t('import.tag.sameName'), hint: t('import.sameName') }] : [],
  ]
}

function outcomeOf(result: ImportResult, t: T): { readonly mark: StateDotState; readonly text: string } {
  switch (result.status) {
    case 'imported': return { mark: 'done', text: t('import.outcome.imported') }
    case 'failed': return { mark: 'error', text: t('import.outcome.failed', { message: result.message }) }
    case 'skipped': return { mark: 'idle', text: t('import.outcome.skipped') }
    /* v8 ignore next -- ImportOutcome.status is a closed union */
    default: return assertNever(result)
  }
}

function renderRow({ item, checked, clash, importing, t, onToggle }: {
  readonly item: ImportItem
  readonly checked: boolean
  readonly clash: boolean
  readonly importing: boolean
  readonly t: T
  readonly onToggle: (item: ImportItem, checked: boolean) => void
}) {
  const tags = tagsOf(item, clash, t)
  const toggle = (next: boolean): void => { onToggle(item, next) }
  return h('li', { key: item.id, class: css.item }, [
    h(Checkbox, {
      className: css.pick,
      label: item.name,
      checked,
      disabled: importing || item.blocked !== undefined,
      onChange: toggle,
    }),
    tags.length === 0
      ? null
      : h(
        'span',
        { class: css.tags },
        tags.map(({ key, text, hint }) =>
          h(
            Tooltip,
            { key, label: hint, side: 'top', maxWidth: 280, portal: true, openOnClick: true },
            {
              default: () =>
                h('button', { type: 'button', class: css.hint }, [
                  h(Tag, { tone: 'neutral', className: css.tag }, { default: () => h('span', { class: css.tagText }, text) }),
                ]),
            },
          ),
        ),
      ),
  ])
}

function renderSourceList({ source, picked, clashes, importing, t, onToggle }: {
  readonly source: ImportSource
  readonly picked: ReadonlySet<string>
  readonly clashes: ReadonlySet<string>
  readonly importing: boolean
  readonly t: T
  readonly onToggle: (item: ImportItem, checked: boolean) => void
}) {
  if (source.state !== 'read') {
    return h('p', { class: css.empty }, t(source.state === 'missing' ? 'import.file.missing' : `import.file.${source.reason}`, { path: source.path }))
  }
  if (source.servers.length === 0) return h('p', { class: css.empty }, t(source.held > 0 ? 'import.file.held' : 'import.file.empty'))
  return groupsOf(source.servers).map(([project, items]) => {
    const rows = items.map(item =>
      renderRow({ item, checked: picked.has(item.id), clash: clashes.has(nameKey(item)), importing, t, onToggle }),
    )
    if (project === undefined) return h('ul', { key: 'user', class: css.list }, rows)
    const title = t('import.project', { project: folderOf(project) })
    return h('section', { key: `project:${project}`, class: css.group, 'aria-label': title }, [
      h('h3', { class: css.groupTitle }, title),
      h('ul', { class: css.list }, rows),
    ])
  })
}

function renderPreviewLists({ state, view, shown, t, setChoice, setTab, onImport }: {
  readonly state: ImportPreview
  readonly view: PreviewView
  readonly shown: ImportSourceKind
  readonly t: T
  readonly setChoice: (choice: Choice) => void
  readonly setTab: (tab: ImportSourceKind) => void
  readonly onImport: (picks: readonly ImportPick[]) => void
}) {
  const { importable, clashes, current, picks, commands } = view
  const togglePick = (item: ImportItem, checked: boolean): void => {
    setChoice(toggled(current, importable, item, checked))
  }
  const setRisk = (risk: boolean): void => { setChoice({ ...current, risk }) }
  const cancelRisk = (): void => { setChoice({ ...current, risk: undefined }) }
  const confirmRisk = (): void => {
    setChoice({ ...current, risk: undefined })
    onImport(picksOf(picks))
  }
  return h('div', { class: css.preview }, [
    state.stale ? h('p', { class: shared.notice, role: 'alert' }, t('import.stale')) : null,
    state.failure !== undefined
      ? h('p', { class: shared.notice, role: 'alert' }, t('import.refused', { message: state.failure }))
      : null,
    h(SourceSwitch, {
      id: TABS,
      label: t('import.sources'),
      value: shown,
      options: state.sources.map(({ kind }) => ({ value: kind, label: t(`import.source.${kind}`) })),
      disabled: state.importing,
      onChange: setTab,
    }),
    h(
      'div',
      { class: css.panels },
      state.sources.map((source) => {
        const hidden = source.kind !== shown
        return h(
          'div',
          {
            key: source.kind,
            id: `${TABS}-${source.kind}-panel`,
            role: 'region',
            'aria-labelledby': `${TABS}-${source.kind}`,
            class: css.panel,
            'aria-hidden': hidden ? true : undefined,
            inert: hidden,
          },
          [
            renderSourceList({
              source,
              picked: current.picked,
              clashes,
              importing: state.importing,
              t,
              onToggle: togglePick,
            }),
          ],
        )
      }),
    ),
    h(RiskConfirmation, {
      open: current.risk !== undefined,
      title: t(commands.length === 1 ? 'stdio.title' : 'import.riskTitle'),
      description: t('import.risk', { commands: commands.join(t('import.riskSeparator')) }),
      acknowledgeLabel: t(commands.length === 1 ? 'stdio.acknowledge' : 'import.acknowledge'),
      cancelLabel: t('form.cancel'),
      closeLabel: t('close'),
      confirmLabel: t('import.confirm', { count: String(picks.length) }),
      acknowledged: current.risk === true,
      onAcknowledgedChange: setRisk,
      onCancel: cancelRisk,
      onConfirm: confirmRisk,
    }),
  ])
}

function renderPreviewButtons({ importing, view, t, setChoice, onImport, onClose }: {
  readonly importing: boolean
  readonly view: PreviewView
  readonly t: T
  readonly setChoice: (choice: Choice) => void
  readonly onImport: (picks: readonly ImportPick[]) => void
  readonly onClose: () => void
}) {
  const { current, picks, commands } = view
  const start = (): void => {
    if (commands.length === 0) onImport(picksOf(picks))
    else setChoice({ ...current, risk: false })
  }
  return h(Fragment, null, [
    h(Button, { variant: 'outline', disabled: importing, onClick: onClose }, { default: () => t('form.cancel') }),
    h(Button, { variant: 'primary', 'aria-busy': importing, disabled: importing || picks.length === 0, onClick: start }, {
      default: () => [
        importing ? h(StateDot, { state: 'ongoing' }) : null,
        importing ? t('import.importing') : t('import.confirm', { count: String(picks.length) }),
      ],
    }),
  ])
}

function renderResults({ id, items, results, t }: {
  readonly id: string
  readonly items: readonly ImportItem[]
  readonly results: readonly ImportResult[]
  readonly t: T
}) {
  const byId = new Map(results.map(result => [result.id, result]))
  return h(
    'ul',
    { id, class: css.list },
    items.map((item) => {
      const result = byId.get(item.id)
      if (result === undefined) return null
      const { mark, text } = outcomeOf(result, t)
      return h('li', { key: item.id, class: css.result }, [
        h('span', { class: css.resultMark }, [h(StateDot, { state: mark })]),
        h('div', { class: css.resultText }, [
          h('span', { class: css.resultName }, item.name),
          h('span', { class: css.resultOutcome }, text),
        ]),
      ])
    }),
  )
}

/**
 * Show the import in one modal through its phases.
 */
export const ImportServersDialog = defineComponent({
  name: 'ImportServersDialog',
  props: {
    state: { type: Object as PropType<OpenImportState>, required: true },
    t: { type: Function as PropType<T>, required: true },
    onRetry: { type: Function as PropType<() => void>, required: true },
    onImport: { type: Function as PropType<(picks: readonly ImportPick[]) => void>, required: true },
    onClose: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    const choice = ref<Choice | undefined>(undefined)
    const tab = ref<ImportSourceKind | undefined>(undefined)
    const buttonRow = ref<HTMLDivElement | null>(null)
    const done = ref<HTMLElement | null>(null)
    const outcomes = useId()

    watch(
      () => [
        props.state.phase,
        props.state.phase === 'preview' && choice.value?.scan === props.state.scan && choice.value.risk !== undefined,
      ] as const,
      ([_phase, asking]) => {
        void nextTick(() => {
          const dialog = buttonRow.value?.closest<HTMLElement>('[role="dialog"]')
          if (dialog == null) return
          const focused = dialog.ownerDocument.activeElement
          if (!asking && (focused === dialog || !dialog.contains(focused))) {
            focusWithoutRing(done.value ?? dialog, { preventScroll: true })
          }
        })
      },
      { flush: 'post', immediate: true },
    )

    const frame = (body: VNodeChild, buttons: VNodeChild, description = '') =>
      h(
        Modal,
        {
          open: true,
          title: props.t('import.action'),
          closeLabel: props.t('close'),
          description,
          onClose: props.onClose,
          className: css.dialog as string,
          contentClassName: css.content as string,
        },
        {
          default: () => body,
          footer: () => h('div', { ref: buttonRow, class: css.buttons }, [buttons]),
        },
      )

    return () => {
      const close = h(Button, { variant: 'outline', onClick: props.onClose }, { default: () => props.t('close') })
      const current = props.state
      switch (current.phase) {
        case 'scanning':
          return frame(
            h('p', { class: css.status, role: 'status' }, [h(StateDot, { state: 'ongoing' }), props.t('import.scanning')]),
            h(Button, { variant: 'outline', onClick: props.onClose }, { default: () => props.t('form.cancel') }),
          )
        case 'failed':
          return frame(
            h('p', { class: shared.notice, role: 'alert' }, [
              props.t('import.scanFailed', { message: current.message }),
              h(Button, { variant: 'ghost', size: 'sm', className: shared.noticeAction, onClick: props.onRetry }, { default: () => props.t('retry') }),
            ]),
            close,
          )
        case 'preview': {
          const view = viewOf(current, choice.value)
          const holder = current.sources.find(source => source.state === 'read' && source.servers.length > 0)
          const shown = tab.value ?? (holder ?? current.sources[0])?.kind
          if (shown === undefined) return frame(h('p', { class: css.empty }, props.t('import.file.empty')), close)
          const offered = view.importable.length > 0
          return frame(
            renderPreviewLists({
              state: current,
              view,
              shown,
              t: props.t,
              setChoice: (next) => { choice.value = next },
              setTab: (next) => { tab.value = next },
              onImport: props.onImport,
            }),
            offered
              ? renderPreviewButtons({
                importing: current.importing,
                view,
                t: props.t,
                setChoice: (next) => { choice.value = next },
                onImport: props.onImport,
                onClose: props.onClose,
              })
              : close,
            offered ? props.t('import.intro') : '',
          )
        }
        case 'done':
          return frame(
            renderResults({ id: outcomes, items: serversOf(current.sources), results: current.results, t: props.t }),
            h(
              Button,
              {
                ref: (el: unknown) => {
                  done.value = el instanceof HTMLElement ? el : (el as { $el?: HTMLElement } | null)?.$el ?? null
                },
                variant: 'primary',
                'aria-describedby': outcomes,
                onClick: props.onClose,
              },
              { default: () => props.t('import.done') },
            ),
          )
        default:
          return assertNever(current)
      }
    }
  },
})
