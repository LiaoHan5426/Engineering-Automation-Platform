import { h, Fragment, defineComponent, shallowRef, watch } from 'vue'
/** Workspace removal confirmation dialog, keyed by its captured request. */
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkspaceId, WorkspaceView } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { WorkspaceActionRequest, WorkspaceBrowserProps } from '../contract/slots.ts'
import css from './WorkspaceBrowser.module.css'

type Props = Pick<
  WorkspaceBrowserProps,
  'deleteWorkspace' | 'settleWorkspaceAction' | 't'
> & {
  request: WorkspaceActionRequest
  workspaces: readonly WorkspaceView[]
}

/** @param props - captured request, current Workspace list, and the deletion. @returns the confirmation dialog. */
export const WorkspaceDialogs = defineComponent(
  (props: Props) => {
    const deleting = shallowRef(false)
    const deleteCommittedId = shallowRef<WorkspaceId | null>(null)
    const deleteError = shallowRef<string | null>(null)

    watch(
      [() => deleteCommittedId.value, () => props.workspaces, () => props.settleWorkspaceAction],
      () => {
        if (
          deleteCommittedId.value === null ||
          props.workspaces.some(workspace => workspace.workspaceId === deleteCommittedId.value)
        ) {
          return
        }
        deleting.value = false
        deleteCommittedId.value = null
        props.settleWorkspaceAction()
      },
      { immediate: true, flush: 'post' },
    )

    const closeDelete = () => {
      if (deleting.value) return
      props.settleWorkspaceAction()
      deleteError.value = null
    }

    const confirmDelete = () => {
      if (deleting.value) return
      deleting.value = true
      deleteCommittedId.value = null
      deleteError.value = null
      props
        .deleteWorkspace(props.request.workspaceId)
        .then(() => {
          deleteCommittedId.value = props.request.workspaceId
        })
        .catch((reason: unknown) => {
          deleting.value = false
          deleteError.value = reason instanceof Error ? reason.message : String(reason)
        })
    }

    return () =>
      h(
        Modal,
        {
          open: true,
          onClose: closeDelete,
          closeLabel: props.t('close'),
          tone: 'warning',
          title: props.t('delete.workspace'),
          description: props.t('delete.desc', { name: props.request.displayTitle }),
        },
        {
          footer: () =>
            h(Fragment, null, [
              h(
                Button,
                { variant: 'outline', disabled: deleting.value, onClick: closeDelete },
                { default: () => props.t('cancel') },
              ),
              h(
                Button,
                { variant: 'primary', className: css.dangerButton ?? '', disabled: deleting.value, onClick: confirmDelete },
                { default: () => props.t('delete') },
              ),
            ]),
          default: () => [
            deleting.value ? h('div', { class: css.deleteStatus, role: 'status' }, props.t('delete.pending')) : null,
            deleteError.value !== null ? h('div', { class: css.renameError, role: 'alert' }, deleteError.value) : null,
          ],
        },
      )
  },
  { props: ['request', 'workspaces', 'deleteWorkspace', 'settleWorkspaceAction', 't'] },
)
