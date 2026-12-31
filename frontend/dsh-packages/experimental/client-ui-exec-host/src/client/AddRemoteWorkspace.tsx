import { defineComponent, h, ref, unref } from 'vue'
import { Button, IconHubOutlineRegular, Modal, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-directory-picker-browse-vue/client'
import type { ExecHostOptionHost } from '../types.ts'
import { ExecHostConnectDialog } from './ExecHostConnectDialog.tsx'
import { useHostConnection, type ConnectHost } from './host-connection.ts'
import { useWorkspaceFlow, type DirectoryCalls } from './workspace-flow.ts'
import type { NS } from './locales.ts'
import css from './AddRemoteWorkspace.module.css'

export interface AddRemoteWorkspaceFace extends DirectoryCalls {
  hooks: { execHosts: SnapshotStore<readonly ExecHostOptionHost[]> }
  connect: ConnectHost
}
type Props = InjectFace<AddRemoteWorkspaceFace> & PropsLocale<typeof NS> & PropsRenderFactories & {
  busy: boolean
  adopt(path: string): Promise<boolean>
}

const OpenFlow = defineComponent(({ owner, end }: { owner: Props; end: () => void }) => {
  const hosts = owner.useExecHosts(value => value)
  const flow = useWorkspaceFlow(owner, end)
  const connection = useHostConnection(owner.connect, flow.enter)
  const initial = unref(hosts)
  const listed = ref(initial.length !== 1)
  let last: string | undefined
  function choose(host: ExecHostOptionHost) {
    last = host.handle
    flow.notice.value = undefined
    connection.start(host)
  }
  if (initial.length === 1) choose(initial[0]!)
  function back() {
    connection.cancel()
    flow.dismiss()
    if (!listed.value) end()
  }
  return () => {
    const { t } = owner
    const opening = connection.opening.value
    if (opening) return h(ExecHostConnectDialog, { opening, onRetry: connection.retry, onCancel: back, t })
    const host = flow.selected.value
    const title = t('flowTitle')
    const closeLabel = t('close')
    if (host) return owner.renderFactorySlot('directory.browser.dialog', {
      open: true, busy: owner.busy || flow.adding.value, title: t('browserTitle', { host: host.displayName }),
      listDirectory: flow.listDirectory, onOpen: flow.openDirectory, onClose: back,
    }, { fallback: h(Modal, { open: true, title, closeLabel, onClose: end }, () => h('p', { role: 'alert', class: css.missing }, t('browserMissing'))) })
    const notice = flow.notice.value
    if (!listed.value && !notice) return null
    const rows = unref(hosts)
    const focus = rows.some(row => row.handle === last) ? last : rows[0]?.handle
    return h(Modal, { open: true, title, closeLabel, onClose: end, className: css.dialog!, contentClassName: css.content!,
      description: t(notice ? 'flowRetry' : 'flowDescription') }, () => [
      notice && h('p', { class: css.notice, role: 'alert' }, notice),
      h('ul', { class: css.places }, rows.map(row => {
        const shared = rows.some(other => other.handle !== row.handle && other.displayName === row.displayName)
        return h('li', { key: row.handle }, [h('button', {
          type: 'button', class: css.place, 'data-modal-autofocus': row.handle === focus ? '' : undefined,
          onClick: () => {
            listed.value = true
            choose(shared ? { ...row, displayName: `${row.displayName} (${row.handle})` } : row)
          },
        }, [row.displayName, shared && h('span', { class: css.handle }, ` ${row.handle}`)])])
      })),
    ])
  }
}, { props: ['owner', 'end'] })

export const AddRemoteWorkspace = defineComponent((props: Props) => {
  const open = ref(false)
  const end = () => { open.value = false }
  return () => [
    h(Tooltip, { label: props.t('flowTitle'), side: 'bottom', delayMs: 500, portal: true }, {
      default: () => h(Button, { 'aria-label': props.t('flowTitle'), disabled: props.busy, onClick: () => { open.value = true } }, () => h(IconHubOutlineRegular, { size: 16 })),
    }),
    open.value && h(OpenFlow, { owner: props, end }),
  ]
}, { inheritAttrs: false, props: ['busy', 'adopt', 'useExecHosts', 'connect', 'listDirectories', 'createWorkspace', 'renderFactorySlot', 't'] })
