/** Auxiliary model and reasoning choices for the active tasks in Settings. */
import { computed, defineComponent, h, ref, shallowRef, useId, watch } from 'vue'
import { IconChevronDownOutlineRegular, Menu, type MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ModelCatalog, ModelCatalogModel } from '@deepseek-ai/dsh-api-settings-controller/types'
import type { SettingsNamespaceView, SettingsPathOpView } from '@deepseek-ai/dsh-api-remotes/client'
import type { SettingsSchemaOperations } from './schema-operations.ts'
import type { ModelsSectionInjected } from './ModelsSection.tsx'
import type { ModelsOperations, SettingsWriteOutcome } from './operations.ts'
import type { AuxiliarySettings, ModelsSettingsStore } from './store.ts'
import css from './ModelsSection.module.css'

type Route = { provider: string; model: string }
type Choice = Route | 'automatic' | 'auxiliary' | 'primary'
type Task = NonNullable<ModelCatalog['auxiliarySlots']>[number]
type Selection =
  | { id?: undefined; model: Route | 'automatic' }
  | { id: string; model: Route | 'auxiliary' | 'primary' }
type Preference = Selection & { reasoningEffort?: string | undefined }
type WriteStatus =
  | { kind: 'saving'; revision: number; pending: Preference }
  | { kind: 'failed'; message: string; stale: boolean; revision: number }

/** Page-owned reads and writes behind the auxiliary selectors. */
export type AuxiliaryActions = {
  schema: SettingsSchemaOperations
  slotLabel: ModelsSettingsStore['slotLabel']
  pickerGroups: ModelsSettingsStore['pickerGroups']
  reload: ModelsSettingsStore['reloadAuxiliary']
  save: (namespace: SettingsNamespaceView, edits: SettingsPathOpView[]) => Promise<SettingsWriteOutcome>
}

export function auxiliaryActions(
  controller: ModelsSettingsStore,
  operations: ModelsOperations,
): Omit<AuxiliaryActions, 'reload'> {
  return {
    schema: controller.schema,
    slotLabel: label => controller.slotLabel(label),
    pickerGroups: groups => controller.pickerGroups(groups),
    save: async (namespace, edits) => {
      const outcome = await operations.writeSettings(namespace.ns, edits, namespace.revision)
      if (outcome.kind === 'written') controller.acceptWrite(namespace, outcome.view)
      return outcome
    },
  }
}

type Props = AuxiliaryActions & {
  tasks?: readonly (Task & { namespace: SettingsNamespaceView })[] | undefined
  data: AuxiliarySettings | undefined
  readOnly: boolean
  loading: boolean
  t: ModelsSectionInjected['t']
}

function preference(schema: SettingsSchemaOperations, namespace: SettingsNamespaceView, task?: Task): Preference {
  const { value } = namespace
  const saved = schema.getPath(value, ['model'])
  const effort = schema.getPath(value, ['reasoningEffort'])
  const provider = schema.getPath(saved, ['provider'])
  const model = schema.getPath(saved, ['model'])
  const route = typeof provider === 'string' && typeof model === 'string' ? { provider, model } : undefined
  const level = typeof effort === 'string' ? { reasoningEffort: effort } : {}
  if (!task) return { model: route ?? 'automatic', ...level }
  const policy = saved === 'auxiliary' || saved === 'primary' ? saved : task.defaultModel
  return { id: task.id, model: route ?? policy, ...level }
}

function edits(model: Choice, effort?: string): SettingsPathOpView[] {
  const clear: SettingsPathOpView = { op: 'unset', path: ['reasoningEffort'] }
  if (effort === undefined) return [{ op: 'set', path: ['model'], value: model }, clear]
  if (effort === '') return [clear]
  return [{ op: 'set', path: ['reasoningEffort'], value: effort }]
}

function keyOf(model: Choice): string {
  return typeof model === 'string' ? model : JSON.stringify([model.provider, model.model])
}

const PreferenceMenu = defineComponent(
  (props: {
    label: string
    value: string
    hint?: string | undefined
    items: MenuEntry[]
    busy: boolean
    disabled: boolean
    onSelect: (key: string) => void
  }) => {
    const open = ref(false)
    const valueId = useId()
    const anchorRef = shallowRef<HTMLButtonElement | null>(null)
    const close = () => {
      open.value = false
    }
    const select = (key: string) => {
      close()
      if (key !== props.value) props.onSelect(key)
    }
    watch(
      () => props.disabled,
      (disabled) => {
        if (open.value && disabled) open.value = false
      },
      { immediate: true },
    )

    return () => {
      const selected = props.items.find(item => item.id === props.value)
      const menuItems: MenuEntry[] = props.hint
        ? props.items.map(item =>
            item.id === 'automatic' && !('type' in item)
              ? {
                  ...item,
                  label: h('span', null, [item.label, h('small', { class: css.menuHint }, props.hint)]),
                }
              : item,
          )
        : props.items

      return [
        h(
          'button',
          {
            ref: anchorRef,
            type: 'button',
            class: css.preferenceTrigger,
            value: props.value,
            disabled: props.disabled,
            'aria-label': props.label,
            'aria-describedby': valueId,
            'aria-busy': props.busy,
            'aria-haspopup': 'menu',
            'aria-expanded': open.value,
            onClick: () => {
              open.value = !open.value
            },
          },
          [
            h('span', { id: valueId }, selected && !('type' in selected) ? [selected.label] : undefined),
            h(IconChevronDownOutlineRegular),
          ],
        ),
        h(Menu, {
          open: open.value && !props.disabled,
          onClose: close,
          items: menuItems,
          selectedId: props.value,
          portal: true,
          autoFocus: true,
          align: 'end',
          minWidthFromAnchor: true,
          anchorRef,
          onSelect: select,
        }),
      ]
    }
  },
  { props: ['label', 'value', 'hint', 'items', 'busy', 'disabled', 'onSelect'] },
)

function preview(catalog: ModelCatalog, model: Choice): Route | undefined {
  if (typeof model !== 'string') return model
  if (model === 'primary') return catalog.default
  const target = catalog.auxiliaryAutomatic
  if (target === 'primary') return catalog.default
  return target ?? undefined
}

const PreferenceRow = defineComponent(
  (props: {
    label: string
    setting: SettingsNamespaceView
    selection: Preference
    disabled: boolean | undefined
    defaultEffort: Task['defaultEffort'] | undefined
    busy: boolean
    shared: Preference
    catalog: ModelCatalog
    routes: ReadonlyMap<string, { route: Route; model: ModelCatalogModel }>
    groups: MenuEntry[]
    t: Props['t']
    write: (setting: SettingsNamespaceView, selection: Selection, effort?: string) => Promise<void>
  }) => {
    const selectModel = (key: string) => {
      const { id } = props.selection
      if (id === undefined && key === 'automatic') void props.write(props.setting, { model: key })
      else if (id !== undefined && (key === 'primary' || key === 'auxiliary'))
        void props.write(props.setting, { id, model: key })
      else {
        const selected = props.routes.get(key)
        if (selected !== undefined) void props.write(props.setting, { ...props.selection, model: selected.route })
      }
    }
    const selectEffort = (key: string) => {
      void props.write(props.setting, props.selection, key)
    }

    return () => {
      const { id, model, reasoningEffort } = props.selection
      const current = keyOf(model)
      const target = model === 'auxiliary' ? props.shared.model : model
      const route = preview(props.catalog, target)
      const reasoning = route && props.routes.get(keyOf(route))?.model.reasoning
      const efforts = reasoning?.efforts ?? []
      const canSelectEffort = efforts.length > 0 || reasoningEffort !== undefined
      const inherited =
        props.defaultEffort === 'inherit' && model === 'auxiliary' ? props.shared.reasoningEffort : undefined
      const level =
        props.defaultEffort === 'lowest' ? efforts[0] : efforts.find(item => item.id === inherited)
      let defaultLabel = props.t('auxiliaryDefault')
      if (level !== undefined) defaultLabel = props.t('retryModeDefault').replace('{mode}', () => level.name)
      else if (inherited !== undefined) defaultLabel = `${props.t('auxiliaryUnavailable')} · ${inherited}`

      const models: MenuEntry[] =
        id === undefined
          ? [{ id: 'automatic', label: props.t('auxiliaryAutomatic') }]
          : [
              { id: 'auxiliary', label: props.t('auxiliaryUseDefault') },
              { id: 'primary', label: props.t('auxiliaryPrimary') },
            ]
      if (typeof model === 'object' && !props.routes.has(current)) {
        models.push({
          id: current,
          disabled: true,
          label: `${props.t('auxiliaryUnavailable')} · ${model.provider}/${model.model}`,
        })
      }
      const levels: MenuEntry[] = [
        { type: 'label', id: 'reasoning-levels', text: props.t('modelReasoning') },
        { id: '', label: defaultLabel },
      ]
      if (reasoningEffort !== undefined && !efforts.some(item => item.id === reasoningEffort)) {
        levels.push({
          id: reasoningEffort,
          disabled: true,
          label: `${props.t('auxiliaryUnavailable')} · ${reasoningEffort}`,
        })
      }

      return h('div', { class: css.auxiliaryRow, 'data-auxiliary-slot': id }, [
        h('span', null, props.label),
        h(PreferenceMenu, {
          label: props.label,
          items: [...models, ...props.groups],
          value: current,
          busy: props.busy,
          hint: id === undefined ? props.t('auxiliaryAutomaticHint') : undefined,
          disabled: Boolean(props.disabled),
          onSelect: selectModel,
        }),
        h(PreferenceMenu, {
          label: `${props.label} · ${props.t('modelReasoning')}`,
          value: reasoningEffort ?? '',
          items: [...levels, ...efforts.map(item => ({ id: item.id, label: item.name }))],
          disabled: Boolean(props.disabled) || !canSelectEffort,
          busy: props.busy && canSelectEffort,
          onSelect: selectEffort,
        }),
      ])
    }
  },
  {
    props: [
      'label',
      'setting',
      'selection',
      'disabled',
      'defaultEffort',
      'busy',
      'shared',
      'catalog',
      'routes',
      'groups',
      't',
      'write',
    ],
  },
)

export const AuxiliaryModels = defineComponent(
  (props: Props) => {
    const refreshing = ref(false)
    const refreshError = ref<string | null>(null)
    const writes = shallowRef<ReadonlyMap<string, WriteStatus>>(new Map())

    const refresh = async () => {
      refreshing.value = true
      writes.value = new Map()
      try {
        refreshError.value = await props.reload()
      } catch {
        refreshError.value = props.t('auxiliaryUnconfirmed')
      } finally {
        refreshing.value = false
      }
    }

    const writing = computed(() => [...writes.value.values()].some(status => status.kind === 'saving'))
    const busy = computed(() => refreshing.value || writing.value)

    const write = async (setting: SettingsNamespaceView, selection: Selection, effort?: string) => {
      const { ns, revision } = setting
      const publish = (status: WriteStatus) => {
        writes.value = new Map(writes.value).set(ns, status)
      }
      publish({ kind: 'saving', revision, pending: { ...selection, reasoningEffort: effort || undefined } })
      try {
        const outcome = await props.save(setting, edits(selection.model, effort))
        if (outcome.kind === 'written') {
          const next = new Map(writes.value)
          next.delete(ns)
          writes.value = next
        } else if (outcome.kind === 'refused') {
          publish({ kind: 'failed', message: outcome.message, stale: false, revision })
        } else {
          publish({
            kind: 'failed',
            message: props.t(outcome.kind === 'conflict' ? 'auxiliaryConflict' : 'auxiliaryUnconfirmed'),
            stale: true,
            revision,
          })
        }
      } catch {
        publish({ kind: 'failed', message: props.t('auxiliaryUnconfirmed'), stale: true, revision })
      }
    }

    return () => {
      const heading = props.tasks ? props.t('title') : props.t('auxiliaryModels')
      const retry = h(
        'button',
        {
          type: 'button',
          class: css.textAction,
          disabled: busy.value,
          onClick: () => {
            void refresh()
          },
        },
        props.t('retry'),
      )

      if (!props.data) return null
      if ('error' in props.data) {
        return h('p', { role: 'alert', class: css.error }, [
          props.t('auxiliaryModels'),
          ' · ',
          props.data.error,
          ' ',
          retry,
        ])
      }
      const { catalog, namespace } = props.data
      const shared = preference(props.schema, namespace)
      const fields = (setting: SettingsNamespaceView, task?: Task) => {
        const status = writes.value.get(setting.ns)
        const saving = status?.kind === 'saving'
        const pending = saving && status.revision === setting.revision ? status.pending : undefined
        let failure
        if (status?.kind === 'failed' && setting.revision <= status.revision) failure = status
        let label = props.t('auxiliaryDefaultModel')
        if (task) label = task.id === 'session-title' ? props.t('sessionTitleModel') : props.slotLabel(task.label)
        return {
          setting,
          failure,
          defaultEffort: task?.defaultEffort,
          label,
          selection: pending ?? (task ? preference(props.schema, setting, task) : shared),
          busy: saving || props.loading,
          disabled:
            props.readOnly ||
            props.loading ||
            refreshing.value ||
            refreshError.value !== null ||
            saving ||
            failure?.stale,
        }
      }

      const rows = props.tasks?.map(task => fields(task.namespace, task)) ?? [fields(namespace)]
      const routes = new Map<string, { route: Route; model: ModelCatalogModel }>()
      const groups: MenuEntry[] = []
      for (const group of props.pickerGroups(catalog.groups)) {
        groups.push({ type: 'label', id: `provider:${group.id}`, text: group.name })
        for (const model of group.models) {
          const route = { provider: group.id, model: model.id }
          const key = keyOf(route)
          routes.set(key, { route, model })
          groups.push({ id: key, label: `${model.name} · ${group.name}` })
        }
      }

      return h(
        'section',
        {
          class: `${css.rowCard} ${css.auxiliary}`,
          'data-plugin-models': props.tasks ? true : undefined,
          'aria-label': heading,
          'aria-busy': busy.value || props.loading,
        },
        [
          h('div', { class: css.sectionHeader }, [
            h('h3', { class: css.rowName }, heading),
            h('p', { class: css.advancedHint }, props.tasks ? props.t('taskModelHint') : props.t('auxiliaryHint')),
          ]),
          ...rows.map(row =>
            h(PreferenceRow, {
              key: row.setting.ns,
              ...row,
              shared,
              catalog,
              routes,
              groups,
              t: props.t,
              write,
            }),
          ),
          props.tasks && props.readOnly ? h('p', { class: css.notice }, props.t('readOnly')) : null,
          writing.value ? h('p', { class: css.advancedHint, role: 'status' }, props.t('applying')) : null,
          props.tasks?.some(task => task.notice === 'history')
            ? h('p', { class: css.advancedHint }, props.t('timelinePrivacy'))
            : null,
          props.tasks?.some(task => task.notice === 'fullAccess')
            ? h('p', { class: css.advancedHint }, props.t('reviewPermission'))
            : null,
          props.tasks?.some(task => task.notice === 'sessionLog')
            ? h('p', { class: css.advancedHint }, props.t('titlePrivacy'))
            : null,
          catalog.failures.length > 0
            ? h('p', { class: css.notice }, [
                props.t('auxiliaryPartial'),
                ' · ',
                catalog.failures.map(item => item.name).join(', '),
                ' ',
                retry,
              ])
            : null,
          refreshError.value !== null ? h('p', { class: css.error, role: 'alert' }, [refreshError.value, ' ', retry]) : null,
          ...rows.map(({ setting, failure, label }) =>
            failure
              ? h('p', { key: setting.ns, class: css.error, role: 'alert' }, [
                  rows.length > 1 ? `${label} · ` : null,
                  failure.message,
                  ' ',
                  retry,
                ])
              : null,
          ),
        ],
      )
    }
  },
  { props: ['tasks', 'data', 'readOnly', 'loading', 't', 'reload', 'slotLabel', 'pickerGroups', 'save', 'schema'] },
)
