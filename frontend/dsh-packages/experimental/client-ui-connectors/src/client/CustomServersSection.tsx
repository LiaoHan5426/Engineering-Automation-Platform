/** The custom servers section: the MCP server rows in a list, and one server's page with its form. */
import { defineComponent, Fragment, h, onMounted, ref, shallowRef, watch } from 'vue'
import type { PropType, VNodeChild } from 'vue'
import { Button, IconSettingsOutlineRegular, PluginArtworkDefault, RiskConfirmation, Switch, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRenderFactories, PropsRuntime, Translate } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-connector-account-vue/client'
import type { CustomServer, CustomServersFace } from './custom-servers-store.ts'
import type { ConnectorsLocaleKey } from './locales.ts'
import { ServerDetail } from './ServerDetail.tsx'
import { draftFromEntry, emptyDraft, type ServerDraft } from '../server-form.ts'
import css from './CustomServers.module.css'

/** What the section shows: its list, the form of a new server, or the page of the server row `id` names. */
export type CustomServersView =
  | { readonly kind: 'list' }
  | { readonly kind: 'new' }
  | { readonly kind: 'server'; readonly id: string }

/** What the Connectors tab passes: the view it shows, and the change the section asks for. */
export interface CustomServersOwnerProps {
  readonly view: CustomServersView
  readonly setView: (view: CustomServersView) => void
}

/** Section props. */
export type CustomServersSectionProps = PropsRuntime<'connectors.custom'> & PropsRenderFactories & PropsLocale<'connectors'> & InjectFace<CustomServersFace>

type T = Translate<ConnectorsLocaleKey>

function summary(server: CustomServer, t: T): string {
  if (server.raw === undefined) return t('custom.unreadable')
  const target = server.raw.transport === 'stdio' ? server.raw.command : server.raw.url
  return typeof target === 'string' ? target : ''
}

function renderServerRow({ server, t, account, setView, switchServer }: {
  readonly server: CustomServer
  readonly t: T
  readonly account: VNodeChild
  readonly setView: (view: CustomServersView) => void
  readonly switchServer: (server: CustomServer, next: boolean) => void
}) {
  const { raw } = server
  const openSettings = (): void => { setView({ kind: 'server', id: server.id }) }
  const toggle = (next: boolean): void => { switchServer(server, next) }
  return h('li', { key: server.id, class: css.server, 'data-custom-server': server.name }, [
    h('span', { class: css.icon, 'aria-hidden': 'true' }, [h(PluginArtworkDefault, { size: 36 })]),
    h('div', { class: css.main }, [
      h('span', { class: css.name }, server.name),
      h('span', { class: css.summary }, summary(server, t)),
      server.state === 'failed' ? h('span', { class: css.reason }, t('custom.failed', { message: server.error })) : null,
    ]),
    h('div', { class: css.actions }, [
      account,
      h(
        Tooltip,
        { label: t('custom.settings'), side: 'bottom', portal: true, delayMs: 300, disabled: raw === undefined },
        {
          default: () =>
            h(Button, {
              variant: 'ghost',
              size: 'sm',
              icon: h(IconSettingsOutlineRegular, { size: 14 }),
              'aria-label': t('custom.settingsLabel', { name: server.name }),
              disabled: raw === undefined,
              onClick: openSettings,
            }),
        },
      ),
      h(Switch, {
        checked: server.state !== 'off',
        disabled: raw === undefined,
        label: t('custom.enableLabel', { name: server.name }),
        onChange: toggle,
      }),
    ]),
  ])
}

/**
 * List the servers or show the page the tab's view names.
 */
export const CustomServersSection = defineComponent({
  name: 'CustomServersSection',
  props: {
    t: { type: Function as PropType<CustomServersSectionProps['t']>, required: true },
    view: { type: Object as PropType<CustomServersView>, required: true },
    setView: { type: Function as PropType<CustomServersSectionProps['setView']>, required: true },
    ensure: { type: Function as PropType<CustomServersSectionProps['ensure']>, required: true },
    retry: { type: Function as PropType<CustomServersSectionProps['retry']>, required: true },
    save: { type: Function as PropType<CustomServersSectionProps['save']>, required: true },
    remove: { type: Function as PropType<CustomServersSectionProps['remove']>, required: true },
    setEnabled: { type: Function as PropType<CustomServersSectionProps['setEnabled']>, required: true },
    probe: { type: Function as PropType<CustomServersSectionProps['probe']>, required: true },
    dismissFailure: { type: Function as PropType<CustomServersSectionProps['dismissFailure']>, required: true },
    renderFactorySlot: { type: Function as PropType<CustomServersSectionProps['renderFactorySlot']>, required: true },
    useCustomServers: { type: Function as PropType<CustomServersSectionProps['useCustomServers']>, required: true },
  },
  setup(props) {
    const state = props.useCustomServers(snapshot => snapshot)
    const enabling = shallowRef<{ server: CustomServer; revision: string } | null>(null)
    const acknowledged = ref(false)
    onMounted(() => { props.ensure() })

    const switchServer = (server: CustomServer, next: boolean): void => {
      if (state.value.status !== 'ready' || !state.value.servers.includes(server)) return
      if (next && server.raw?.transport === 'stdio') {
        acknowledged.value = false
        enabling.value = { server, revision: state.value.revision }
        return
      }
      props.setEnabled(server.id, next)
    }

    const cancelEnabling = (): void => { enabling.value = null; acknowledged.value = false }
    watch([() => state.value.revision, () => state.value.status], cancelEnabling, { flush: 'sync' })
    const confirmEnabling = (): void => {
      const pending = enabling.value
      if (!pending || !acknowledged.value || state.value.status !== 'ready' || pending.revision !== state.value.revision) return
      cancelEnabling()
      props.setEnabled(pending.server.id, true)
    }

    return () => {
      const current = state.value
      if (current.status === 'unavailable') return null
      const open = props.view.kind === 'server' ? current.servers.find(server => server.id === props.view.id) : undefined

      const notices = h(Fragment, null, [
        current.status === 'error'
          ? h('p', { class: css.notice, role: 'alert' }, [
            props.t('custom.loadFailed'),
            h(Button, { variant: 'ghost', size: 'sm', className: css.noticeAction, onClick: props.retry }, { default: () => props.t('retry') }),
          ])
          : null,
        current.failure !== undefined
          ? h('p', { class: css.notice, role: 'alert' }, [
            current.failure.kind === 'conflict'
              ? props.t('custom.conflict')
              : props.t('custom.refused', { message: current.failure.message }),
            h(Button, { variant: 'ghost', size: 'sm', className: css.noticeAction, onClick: props.dismissFailure }, { default: () => props.t('close') }),
          ])
          : null,
      ])

      if (props.view.kind !== 'list') {
        const raw = open?.raw
        if (props.view.kind === 'server' && raw === undefined) {
          return h('section', { class: css.page, 'data-custom-servers': '' }, [
            notices,
            current.status === 'ready' ? h('p', { class: css.notice, role: 'alert' }, props.t('custom.gone')) : null,
          ])
        }
        const running = open?.state === 'on' ? open : undefined
        const onSave = (draft: ServerDraft): void => {
          if (state.value.status !== 'ready' || state.value.revision !== current.revision || state.value.saving) return
          void props.save(draft, open?.id).then((saved) => { if (saved) props.setView({ kind: 'list' }) })
        }
        const probeOpen = (): void => {
          if (open !== undefined) props.probe(open.name)
        }
        const deleteOpen = (): void => {
          if (open === undefined) return
          props.remove(open.id)
          props.setView({ kind: 'list' })
        }
        return h('section', { class: css.page, 'data-custom-servers': '' }, [
          notices,
          h(ServerDetail, {
            key: open?.id ?? '',
            revision: current.revision,
            initial: open === undefined || raw === undefined ? emptyDraft() : draftFromEntry(open.name, raw),
            status: open,
            entry: raw,
            taken: current.servers.filter(server => server !== open).map(server => server.name),
            saving: current.saving,
            t: props.t,
            account: running === undefined || raw?.oauth === undefined
              ? null
              : props.renderFactorySlot('connector.account', { account: `mcp:${running.name}`, presentation: 'section' }),
            probe: running === undefined ? undefined : current.probes[running.name],
            onProbe: running === undefined ? undefined : probeOpen,
            onDelete: open === undefined || open.inherited ? undefined : deleteOpen,
            onSave,
          }),
        ])
      }

      return h('section', { class: css.section, 'data-custom-servers': '' }, [
        h('h3', { class: css.heading }, props.t('custom.title')),
        notices,
        current.status === 'ready' && current.servers.length === 0
          ? h('p', { class: css.empty }, props.t('custom.empty'))
          : null,
        h(
          'ul',
          { class: css.list },
          current.servers.map(server =>
            renderServerRow({
              server,
              t: props.t,
              setView: props.setView,
              switchServer,
              account: server.raw?.oauth === undefined || server.state !== 'on'
                ? null
                : props.renderFactorySlot('connector.account', { account: `mcp:${server.name}`, presentation: 'status' }),
            }),
          ),
        ),
        enabling.value !== null
          ? h(RiskConfirmation, {
            open: true,
            title: props.t('stdio.title'),
            description: props.t('stdio.enableBody', { command: summary(enabling.value.server, props.t) }),
            acknowledgeLabel: props.t('stdio.acknowledge'),
            cancelLabel: props.t('form.cancel'),
            closeLabel: props.t('close'),
            confirmLabel: props.t('stdio.enableConfirm'),
            acknowledged: acknowledged.value,
            onAcknowledgedChange: (val: boolean) => { acknowledged.value = val },
            onCancel: cancelEnabling,
            onConfirm: confirmEnabling,
          })
          : null,
      ])
    }
  },
})
