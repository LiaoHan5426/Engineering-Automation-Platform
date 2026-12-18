/** The agent that answers a bot: its dispatcher's preset, model and working directory. */
import { defineComponent, Fragment, h, onBeforeUnmount, onMounted, ref } from 'vue'
import type { PropType } from 'vue'
import { Button, IconFolderOpenOutlineRegular, Menu, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ImBotDispatchView } from '../types.ts'
import type { Translate } from './copy.ts'
import { ChoiceField, TextField, type ChoiceGroup } from './DialogParts.tsx'
import type { DispatchChoices } from './model.ts'
import css from './Dialog.module.css'

/** The dispatcher as a dialog holds it; every field empty means the bot has none. */
export interface DispatchDraft {
  readonly agentPreset: string
  readonly provider: string
  readonly model: string
  readonly cwd: string
}

/** Why a dispatcher draft cannot be saved. */
export type DispatchProblem = 'dispatchIncomplete' | 'cwdRelative'

/** One Workspace the working directory can be taken from. */
export interface WorkspaceChoice {
  readonly path: string
  readonly title: string
}

export function dispatchDraft(dispatch: ImBotDispatchView | undefined): DispatchDraft {
  return {
    agentPreset: dispatch?.agentPreset ?? '', provider: dispatch?.provider ?? '', model: dispatch?.model ?? '',
    cwd: dispatch?.cwd ?? '',
  }
}

function trimmed(draft: DispatchDraft): DispatchDraft {
  return { agentPreset: draft.agentPreset.trim(), provider: draft.provider.trim(), model: draft.model.trim(), cwd: draft.cwd.trim() }
}

function isEmpty(draft: DispatchDraft): boolean {
  return Object.values(trimmed(draft)).every(value => value === '')
}

export function isAbsolutePath(path: string): boolean {
  return path.startsWith('/') || /^[A-Za-z]:[\\/]/.test(path) || path.startsWith('\\\\')
}

export function dispatchProblem(draft: DispatchDraft): DispatchProblem | undefined {
  if (isEmpty(draft)) return undefined
  const fields = trimmed(draft)
  if (Object.values(fields).some(value => value === '')) return 'dispatchIncomplete'
  return isAbsolutePath(fields.cwd) ? undefined : 'cwdRelative'
}

export function dispatchOf(draft: DispatchDraft): ImBotDispatchView | undefined {
  return isEmpty(draft) ? undefined : trimmed(draft)
}

function offered(groups: readonly ChoiceGroup[] | undefined): ChoiceGroup[] | undefined {
  const shown = groups?.filter(group => group.options.length > 0) ?? []
  return shown.length === 0 ? undefined : shown
}

const MODEL_KEY_SEPARATOR = '\u001f'

/**
 * Edit the agent that answers a bot: its preset, model and working directory.
 */
export const DispatchFields = defineComponent({
  name: 'DispatchFields',
  props: {
    t: { type: Function as PropType<Translate>, required: true },
    draft: { type: Object as PropType<DispatchDraft>, required: true },
    onChange: { type: Function as PropType<(draft: DispatchDraft) => void>, required: true },
    loadChoices: { type: Function as PropType<() => Promise<DispatchChoices>>, required: true },
    workspaces: { type: Array as PropType<readonly WorkspaceChoice[]>, required: true },
    showProblem: { type: Boolean, required: true },
  },
  setup(props) {
    const choices = ref<DispatchChoices | undefined>()
    const workspaceMenu = ref(false)
    let active = true

    onMounted(() => {
      void props.loadChoices().then((value) => {
        if (active) choices.value = value
      })
    })
    onBeforeUnmount(() => { active = false })

    const set = (patch: Partial<DispatchDraft>): void => {
      props.onChange({ ...props.draft, ...patch })
    }
    const setModelKey = (key: string): void => {
      const [provider = '', model = ''] = key.split(MODEL_KEY_SEPARATOR)
      set({ provider, model })
    }
    const closeWorkspaceMenu = (): void => { workspaceMenu.value = false }
    const selectWorkspace = (cwd: string): void => {
      workspaceMenu.value = false
      set({ cwd })
    }

    return () => {
      const draft = props.draft
      const problem = dispatchProblem(draft)
      const presetGroups = offered(
        choices.value?.presets === undefined
          ? undefined
          : [{ id: 'presets', label: '', options: choices.value.presets.map(preset => ({ id: preset.id, label: preset.name })) }],
      )
      const modelGroups = offered(
        choices.value?.providers?.map(provider => ({
          id: provider.id,
          label: provider.name,
          options: provider.models.map(model => ({ id: `${provider.id}${MODEL_KEY_SEPARATOR}${model.id}`, label: model.name })),
        })),
      )
      let modelKey = ''
      if (draft.provider !== '' || draft.model !== '') modelKey = `${draft.provider}${MODEL_KEY_SEPARATOR}${draft.model}`

      return h('section', { class: css.section, 'aria-label': props.t('agent') }, [
        h('h3', { class: css.sectionTitle }, props.t('agent')),
        isEmpty(draft) ? h('p', { class: css.hint }, props.t('dispatchLater')) : null,
        h('div', { class: css.group }, [
          presetGroups === undefined
            ? h(TextField, { label: props.t('agentPreset'), value: draft.agentPreset, onChange: agentPreset => { set({ agentPreset }) } })
            : h(ChoiceField, {
              label: props.t('agentPreset'),
              value: draft.agentPreset,
              groups: presetGroups,
              placeholder: props.t('choose'),
              onChange: agentPreset => { set({ agentPreset }) },
            }),
          modelGroups === undefined
            ? h(Fragment, null, [
              h(TextField, { label: props.t('provider'), value: draft.provider, onChange: provider => { set({ provider }) } }),
              h(TextField, { label: props.t('model'), value: draft.model, onChange: model => { set({ model }) } }),
            ])
            : h(ChoiceField, {
              label: props.t('model'),
              groups: modelGroups,
              placeholder: props.t('choose'),
              value: modelKey,
              onChange: setModelKey,
            }),
          h(TextField, {
            label: props.t('cwd'),
            value: draft.cwd,
            placeholder: props.t('cwdPlaceholder'),
            onChange: cwd => { set({ cwd }) },
            problem: props.showProblem && problem !== undefined ? props.t(problem) : undefined,
            end: props.workspaces.length === 0
              ? undefined
              : h(Menu, {
                open: workspaceMenu.value,
                onClose: closeWorkspaceMenu,
                align: 'end',
                portal: true,
                autoFocus: true,
                items: props.workspaces.map(workspace => ({
                  id: workspace.path,
                  label: h('span', { class: css.workspaceItem }, [
                    h('span', null, workspace.title),
                    h('span', { class: css.workspacePath }, workspace.path),
                  ]),
                })),
                onSelect: selectWorkspace,
                anchor: h(
                  Tooltip,
                  { label: props.t('cwdWorkspaces'), side: 'top', portal: true, disabled: workspaceMenu.value },
                  {
                    default: () =>
                      h(
                        Button,
                        {
                          variant: 'outline',
                          className: css.pathButton,
                          'aria-label': props.t('cwdWorkspaces'),
                          'aria-haspopup': 'menu',
                          'aria-expanded': workspaceMenu.value,
                          onClick: () => { workspaceMenu.value = !workspaceMenu.value },
                        },
                        { default: () => h(IconFolderOpenOutlineRegular, { size: 16 }) },
                      ),
                  },
                ),
              }),
          }),
        ]),
      ])
    }
  },
})
