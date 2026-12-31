import {
  h,
  Fragment,
  defineComponent,
  computed,
  ref,
  shallowRef,
  watch,
  onMounted,
  onBeforeUnmount,
  useId,
} from 'vue'
/**
 * The Edit workspace dialog, answered from one pending request: a Workspace's name
 * and its folders. The folders are the resources of the environment the
 * Workspace owns, the main folder first. Saving writes a changed name to the
 * Workspace and a changed list to that environment.
 */
import {
  Button,
  IconCloseOutlineRegular,
  IconFolderCloseRegular,
  IconPlusOutlineRegular,
  IconWarningTriangleOutlineRegular,
  Modal,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {
  EnvironmentResource,
  WorkspaceCommandError,
  WorkspaceView,
} from '@deepseek-ai/dsh-api-workspace-controller/client'
import { workspaceDisplayTitle } from '@deepseek-ai/dsh-api-workspace-controller/default-workspace'
import { abbreviateHomePath, pathPartsOf } from '@deepseek-ai/dsh-util-workspace-path'
import type { DirectoryFlowOwnerProps, EditProjectDialogProps } from './contract/slots.ts'
import css from './EditProjectDialog.module.css'

const ROOT = /^(?:[/\\]|[A-Za-z]:[/\\])$/

type Translate = EditProjectDialogProps['t']

type ShownError =
  | { readonly kind: 'foldersInvalid' | 'gone' | 'saveFailed' }
  | { readonly kind: 'pick'; readonly message: string }

function failureOf(reason: unknown): ShownError {
  const code =
    reason instanceof Error && reason.name === 'WorkspaceCommandError'
      ? (reason as WorkspaceCommandError).rpcError.code
      : undefined
  if (code === 'workspace/environment-resources-invalid') return { kind: 'foldersInvalid' }
  if (code === 'workspace/not-found' || code === 'workspace/environment-not-found') return { kind: 'gone' }
  return { kind: 'saveFailed' }
}

function errorText(error: ShownError, anyUnavailable: boolean, t: Translate): string {
  if (error.kind === 'pick') return error.message
  if (error.kind === 'foldersInvalid' && anyUnavailable) return t('project.error.foldersUnavailable')
  return t(`project.error.${error.kind}`)
}

function folderParts(path: string, home: string | undefined): { readonly name: string; readonly parent: string } {
  const { directory, name } = pathPartsOf(abbreviateHomePath(path, home))
  return { name, parent: ROOT.test(directory) ? directory : directory.replace(/[/\\]+$/, '') }
}

function resourceListKey(resources: readonly EnvironmentResource[]): string {
  return resources.map(resource => `${resource.kind}\0${resource.path}`).join('\0')
}

function sameResources(left: readonly EnvironmentResource[], right: readonly EnvironmentResource[]): boolean {
  return resourceListKey(left) === resourceListKey(right)
}

const FolderRow = defineComponent(
  (props: {
    readonly path: string
    readonly home: string | undefined
    readonly main: boolean
    readonly sole: boolean
    readonly editable: boolean
    readonly unavailable: boolean
    readonly busy: boolean
    readonly onMakeMain: (path: string) => void
    readonly onRemove: (path: string) => void
    readonly t: Translate
  }) => {
    const parts = computed(() => folderParts(props.path, props.home))
    return () =>
      h(
        'li',
        {
          class: css.folderRow,
          'data-project-folder': '',
          'data-unavailable': props.unavailable ? '' : undefined,
        },
        [
          h('span', { class: css.folderIcon, 'aria-hidden': 'true' }, [
            props.unavailable
              ? h(IconWarningTriangleOutlineRegular, { size: 16 })
              : h(IconFolderCloseRegular, { size: 16 }),
          ]),
          h('span', { class: css.folder, title: props.path }, [
            h('span', { class: css.folderName }, parts.value.name),
            props.unavailable
              ? h(
                  'span',
                  { class: css.unavailable, title: props.t('project.folder.unavailableReason') },
                  props.t('project.folder.unavailable'),
                )
              : parts.value.parent !== ''
                ? h('span', { class: css.folderParent }, parts.value.parent)
                : null,
          ]),
          props.main && !props.sole ? h('span', { class: css.mainTag }, props.t('project.folder.main')) : null,
          !props.main && props.editable
            ? h(
                Button,
                {
                  size: 'sm',
                  disabled: props.busy || props.unavailable,
                  onClick: () => {
                    props.onMakeMain(props.path)
                  },
                },
                { default: () => props.t('project.folder.makeMain') },
              )
            : null,
          props.editable
            ? h(
                Tooltip,
                { label: props.t('project.folder.remove', { name: parts.value.name }), side: 'bottom', delayMs: 500, portal: true },
                {
                  default: () =>
                    h(
                      Button,
                      {
                        size: 'sm',
                        class: css.removeFolder,
                        'aria-label': props.t('project.folder.remove', { name: parts.value.name }),
                        disabled: props.busy || props.sole,
                        onClick: () => {
                          props.onRemove(props.path)
                        },
                      },
                      { default: () => h(IconCloseOutlineRegular, { size: 14 }) },
                    ),
                },
              )
            : null,
        ],
      )
  },
  {
    props: ['path', 'home', 'main', 'sole', 'editable', 'unavailable', 'busy', 'onMakeMain', 'onRemove', 't'],
  },
)

type ProjectFormProps = EditProjectDialogProps & {
  readonly project: WorkspaceView
}

const ProjectForm = defineComponent(
  (props: ProjectFormProps) => {
    const savedResources = props.useEnvironments(
      list => list.find(row => row.environmentId === props.project.defaultEnvironmentId)?.resources,
    )
    const home = props.useHostInfo(info => info.home)
    const flowAvailable = props.useDirectoryFlow(occupied => occupied)
    const mayChangeFolders = props.useRemoteAccess('workspace/updateEnvironment')
    const foldersEditable = computed(() => mayChangeFolders && savedResources.value !== undefined)
    const listedFolders = computed<readonly EnvironmentResource[]>(
      () => savedResources.value ?? [{ kind: 'dir', path: props.project.path }],
    )
    const shownTitle = computed(() => workspaceDisplayTitle(props.project.title, props.t('workspace.defaultName')))
    const editedName = ref<string | null>(null)
    const draft = computed(() => editedName.value ?? shownTitle.value)
    const editedFolders = shallowRef<readonly EnvironmentResource[] | null>(null)
    const folders = computed(() => editedFolders.value ?? listedFolders.value)
    const flowOpen = ref(false)
    watch(
      [flowOpen, flowAvailable],
      ([open, available]) => {
        if (open && !available) flowOpen.value = false
      },
      { immediate: true },
    )
    const unavailable = props.useUnavailableDirectories(paths => paths)
    const mayCheckFolders = props.useRemoteAccess('workspace/checkResources')

    const runCheck = () => {
      if (mayCheckFolders) props.checkFolders(listedFolders.value)
    }
    watch([() => mayCheckFolders, listedFolders], runCheck, { immediate: true })
    onMounted(() => {
      window.addEventListener('focus', runCheck)
    })
    onBeforeUnmount(() => {
      window.removeEventListener('focus', runCheck)
    })

    const saving = ref(false)
    const error = shallowRef<ShownError | null>(null)
    const composing = ref(false)
    const foldersLabelId = useId()
    const trimmed = computed(() => draft.value.trim())
    const titleChanged = computed(() => trimmed.value !== props.project.title && trimmed.value !== shownTitle.value)
    const foldersChanged = computed(() => !sameResources(folders.value, listedFolders.value))
    const blocked = computed(() => saving.value || trimmed.value === '')

    const close = () => {
      if (!saving.value) props.settleEditProject()
    }
    const save = () => {
      if (blocked.value) return
      if (!titleChanged.value && !foldersChanged.value) {
        props.settleEditProject()
        return
      }
      saving.value = true
      error.value = null
      props
        .saveProject(props.project, {
          ...(titleChanged.value ? { title: trimmed.value } : {}),
          ...(foldersChanged.value ? { resources: folders.value } : {}),
        })
        .then(props.settleEditProject, (reason: unknown) => {
          const failure = failureOf(reason)
          saving.value = false
          error.value = failure
          if (failure.kind === 'foldersInvalid' && mayCheckFolders) props.checkFolders(folders.value)
        })
    }

    const changeFolders = (next: readonly EnvironmentResource[]) => {
      editedFolders.value = next
      error.value = null
    }
    const makeMain = (path: string) => {
      changeFolders([
        ...folders.value.filter(other => other.path === path),
        ...folders.value.filter(other => other.path !== path),
      ])
    }
    const removeFolder = (path: string) => {
      changeFolders(folders.value.filter(other => other.path !== path))
    }
    const addPicked = (path: string) => {
      flowOpen.value = false
      error.value = null
      if (!folders.value.some(other => other.path === path)) {
        editedFolders.value = [...folders.value, { kind: 'dir', path }]
      }
    }
    const cancelFlow = () => {
      flowOpen.value = false
    }
    const failFlow = (message: string) => {
      flowOpen.value = false
      error.value = { kind: 'pick', message }
    }
    const flowOwner = computed<DirectoryFlowOwnerProps>(() => ({
      open: flowOpen.value,
      busy: false,
      onPicked: addPicked,
      onCancel: cancelFlow,
      onError: failFlow,
    }))

    return () =>
      h(Fragment, null, [
        h(
          Modal,
          {
            open: true,
            onClose: close,
            closeLabel: props.t('close'),
            class: css.dialog as string,
            title: props.t('project.edit.title'),
          },
          {
            footer: () =>
              h(Fragment, null, [
                h(
                  Button,
                  { variant: 'outline', disabled: saving.value, onClick: close },
                  { default: () => props.t('cancel') },
                ),
                h(
                  Button,
                  { variant: 'primary', disabled: blocked.value, onClick: save },
                  { default: () => props.t('save') },
                ),
              ]),
            default: () => [
              h('input', {
                class: css.nameInput,
                value: draft.value,
                'aria-label': props.t('field.workspaceName'),
                'data-modal-autofocus': true,
                disabled: saving.value,
                onFocus: (e: FocusEvent) => {
                  ;(e.target as HTMLInputElement).select()
                },
                onInput: (e: Event) => {
                  editedName.value = (e.target as HTMLInputElement).value
                  error.value = null
                },
                onCompositionstart: () => {
                  composing.value = true
                },
                onCompositionend: () => {
                  composing.value = false
                },
                onKeydown: (e: KeyboardEvent) => {
                  if (e.key !== 'Enter' || composing.value) return
                  e.preventDefault()
                  save()
                },
              }),
              h('div', { class: css.fieldLabel, id: foldersLabelId }, props.t('project.field.folders')),
              h('div', { class: css.folderList }, [
                h(
                  'ul',
                  { class: css.folders, 'aria-labelledby': foldersLabelId },
                  folders.value.map(({ path }, index) =>
                    h(FolderRow, {
                      key: path,
                      path,
                      home: home.value,
                      main: index === 0,
                      sole: folders.value.length === 1,
                      editable: foldersEditable.value,
                      unavailable: unavailable.value.has(path),
                      busy: saving.value,
                      onMakeMain: makeMain,
                      onRemove: removeFolder,
                      t: props.t,
                    }),
                  ),
                ),
                foldersEditable.value && flowAvailable.value
                  ? h(
                      'button',
                      {
                        type: 'button',
                        class: css.addFolder,
                        disabled: saving.value || flowOpen.value,
                        onClick: () => {
                          flowOpen.value = true
                        },
                      },
                      [h(IconPlusOutlineRegular, { size: 14 }), props.t('project.folder.add')],
                    )
                  : null,
              ]),
              foldersEditable.value ? h('p', { class: css.hint }, props.t('project.field.foldersHint')) : null,
              error.value !== null
                ? h(
                    'div',
                    { class: css.error, role: 'alert' },
                    errorText(
                      error.value,
                      folders.value.some(folder => unavailable.value.has(folder.path)),
                      props.t,
                    ),
                  )
                : null,
            ],
          },
        ),
        props.renderSlot('workspace.dialogs.directoryFlow', flowOwner.value),
      ])
  },
  {
    props: [
      'project',
      'useEnvironments',
      'useHostInfo',
      'useDirectoryFlow',
      'useUnavailableDirectories',
      'useRemoteAccess',
      'renderSlot',
      'saveProject',
      'settleEditProject',
      'checkFolders',
      't',
      'useWorkspaces',
      'useEditProjectRequest',
    ] as unknown as Array<keyof ProjectFormProps>,
  },
)

export const EditProjectDialog = defineComponent(
  (props: EditProjectDialogProps) => {
    const workspaceId = props.useEditProjectRequest(value => value)
    const project = props.useWorkspaces(snapshot =>
      snapshot.items.find(item => item.workspaceId === workspaceId.value),
    )
    return () => {
      if (project.value === undefined) return null
      return h(ProjectForm, {
        ...(props as unknown as Record<string, unknown>),
        key: project.value.workspaceId,
        project: project.value,
      } as unknown as ProjectFormProps)
    }
  },
  {
    props: [
      'useEditProjectRequest',
      'useWorkspaces',
      'useEnvironments',
      'useHostInfo',
      'useDirectoryFlow',
      'useUnavailableDirectories',
      'useRemoteAccess',
      'renderSlot',
      'saveProject',
      'settleEditProject',
      'checkFolders',
      't',
    ] as unknown as Array<keyof EditProjectDialogProps>,
  },
)
