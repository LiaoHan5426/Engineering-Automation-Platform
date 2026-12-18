/**
 * The Connectors tab: official connectors above the custom servers section, and the page of an uninstalled connector.
 */
import { defineComponent, h, onMounted } from 'vue'
import type { PropType } from 'vue'
import { Button, Switch } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRenderSlots, PropsRuntime, Translate } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PluginTabProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { assertNever } from '@deepseek-ai/dsh-util-values'
import dingtalk from './assets/dingtalk.svg'
import feishu from './assets/feishu.svg'
import linear from './assets/linear.svg'
import notion from './assets/notion.svg'
import tencentDocs from './assets/tencent-docs.svg'
import tencentMeeting from './assets/tencent-meeting.svg'
import wecom from './assets/wecom.svg'
import { ConnectorPage } from './ConnectorPage.tsx'
import { CONNECTORS, type Connector, type ConnectorId } from './connectors.ts'
import type { ConnectorsFace, ConnectorStatus } from './connectors-store.ts'
import type { CustomServersView } from './CustomServersSection.tsx'
import type { ConnectorsLocaleKey } from './locales.ts'
import css from './ConnectorsTab.module.css'

const ICONS: Readonly<Record<ConnectorId, string>> = {
  'feishu': feishu, 'wecom': wecom, 'dingtalk': dingtalk, 'tencent-meeting': tencentMeeting, 'notion': notion,
  'tencent-docs': tencentDocs, 'linear': linear,
}

const NEW_PAGE = 'new'
const SERVER_PAGE = 'server:'
const CONNECTOR_PAGE = 'connector:'

function viewOf(page: string | undefined): CustomServersView {
  if (page === undefined) return { kind: 'list' }
  return page.startsWith(SERVER_PAGE) ? { kind: 'server', id: page.slice(SERVER_PAGE.length) } : { kind: 'new' }
}

/** What the Connectors tab passes to each of its actions: the change of the view it shows. */
export interface ConnectorsActionOwnerProps {
  readonly setView: (view: CustomServersView) => void
}

/**
 * Tab props.
 */
export type ConnectorsTabProps = PropsRuntime<'plugins.tab'> & PropsRenderSlots<'connectors.actions' | 'connectors.custom'>
  & PropsLocale<'connectors'> & InjectFace<ConnectorsFace>

function renderConnectorRow({ connector, status, busy, version, t, install, openPackage, openPage, setEnabled }: {
  readonly connector: Connector
  readonly status: ConnectorStatus | undefined
  readonly busy: boolean
  readonly version: string | undefined
  readonly t: Translate<ConnectorsLocaleKey>
  readonly install: PluginTabProps['install']
  readonly openPackage: PluginTabProps['openPackage']
  readonly openPage: PluginTabProps['openPage']
  readonly setEnabled: ConnectorsFace['setEnabled']
}) {
  const { id, packageName } = connector
  const title = t(`${id}.title`)
  const installed = status === 'installed' || status === 'enabled'
  const listed = status !== undefined
  const onToggle = (enabled: boolean): void => { setEnabled(packageName, enabled) }
  const installConnector = (): void => {
    if (version === undefined) return
    install({ spec: `${packageName}@${version}`, title, version })
  }
  return h('li', { key: id, class: listed ? `${css.row} ${css.link}` : css.row, 'data-connector': id }, [
    h('span', { class: css.icon, 'aria-hidden': 'true' }, [
      h('img', { src: ICONS[id], width: 36, height: 36, alt: '' }),
    ]),
    h('div', { class: css.main }, [
      listed
        ? h(
          'button',
          {
            type: 'button',
            class: `${css.title} ${css.open}`,
            'aria-label': t('openTitle', { name: title }),
            onClick: () => {
              if (installed) openPackage(packageName)
              else openPage(`${CONNECTOR_PAGE}${id}`)
            },
          },
          title,
        )
        : h('span', { class: css.title }, title),
      h('span', { class: css.description }, t(`${id}.description`)),
    ]),
    h('div', { class: css.end }, [
      installed
        ? h(Switch, { checked: status === 'enabled', label: title, disabled: busy, onChange: onToggle })
        : null,
      status === 'missing' && version !== undefined
        ? h(
          Button,
          { variant: 'outline', size: 'sm', 'aria-label': t('installTitle', { name: title }), onClick: installConnector },
          { default: () => t('install') },
        )
        : null,
    ]),
  ])
}

/**
 * List every official connector above the custom servers section, with the tab's actions at the end of the first heading's row.
 */
export const ConnectorsTab = defineComponent({
  name: 'ConnectorsTab',
  props: {
    t: { type: Function as PropType<ConnectorsTabProps['t']>, required: true },
    install: { type: Function as PropType<ConnectorsTabProps['install']>, required: true },
    openPackage: { type: Function as PropType<ConnectorsTabProps['openPackage']>, required: true },
    page: { type: String, default: undefined },
    openPage: { type: Function as PropType<ConnectorsTabProps['openPage']>, required: true },
    closePage: { type: Function as PropType<ConnectorsTabProps['closePage']>, required: true },
    ensure: { type: Function as PropType<ConnectorsTabProps['ensure']>, required: true },
    retry: { type: Function as PropType<ConnectorsTabProps['retry']>, required: true },
    setEnabled: { type: Function as PropType<ConnectorsTabProps['setEnabled']>, required: true },
    version: { type: String, default: undefined },
    useConnectors: { type: Function as PropType<ConnectorsTabProps['useConnectors']>, required: true },
    useLocale: { type: Function as PropType<ConnectorsTabProps['useLocale']>, required: true },
    renderSlot: { type: Function as PropType<ConnectorsTabProps['renderSlot']>, required: true },
  },
  setup(props) {
    const state = props.useConnectors(snapshot => snapshot)
    const language = props.useLocale(snapshot => snapshot.active)
    onMounted(() => { props.ensure() })

    return () => {
      const currentState = state.value
      const opened = CONNECTORS.find(connector => props.page === `${CONNECTOR_PAGE}${connector.id}`)
      if (opened !== undefined) {
        return h('section', { class: css.section, 'data-connectors': '' }, [
          h(ConnectorPage, {
            connector: opened,
            icon: ICONS[opened.id],
            status: currentState.connectors[opened.packageName],
            version: props.version,
            language: language.value,
            t: props.t,
            install: props.install,
            openPackage: props.openPackage,
          }),
        ])
      }
      const customView = viewOf(props.page)
      const setCustomView = (view: CustomServersView): void => {
        switch (view.kind) {
          case 'list': props.closePage(); return
          case 'new': props.openPage(NEW_PAGE); return
          case 'server': props.openPage(`${SERVER_PAGE}${view.id}`); return
          /* v8 ignore next -- closed view union */
          default: assertNever(view)
        }
      }
      const custom = props.renderSlot('connectors.custom', { view: customView, setView: setCustomView })
      if (customView.kind !== 'list') {
        return h('section', { class: css.section, 'data-connectors': '' }, [custom])
      }
      const failed = CONNECTORS.find(connector => connector.packageName === currentState.failed)
      return h('section', { class: css.section, 'data-connectors': '' }, [
        h('div', { class: css.headingRow }, [
          h('h3', { class: css.heading }, props.t('official')),
          h('div', { class: css.actions }, [props.renderSlot('connectors.actions', { setView: setCustomView })]),
        ]),
        currentState.status === 'error'
          ? h('p', { class: css.notice, role: 'alert' }, [
            props.t('loadFailed'),
            h(Button, { variant: 'ghost', size: 'sm', onClick: props.retry }, { default: () => props.t('retry') }),
          ])
          : null,
        failed !== undefined
          ? h('p', { class: css.notice, role: 'alert' }, props.t('switchFailed', { name: props.t(`${failed.id}.title`) }))
          : null,
        h('ul', { class: css.list, 'aria-busy': currentState.status === 'loading' },
          CONNECTORS.map(connector =>
            renderConnectorRow({
              connector,
              status: currentState.connectors[connector.packageName],
              busy: currentState.busy.includes(connector.packageName),
              version: props.version,
              t: props.t,
              install: props.install,
              openPackage: props.openPackage,
              openPage: props.openPage,
              setEnabled: props.setEnabled,
            }),
          ),
        ),
        custom,
      ])
    }
  },
})
