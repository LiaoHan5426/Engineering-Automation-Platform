/**
 * The page the Connectors tab draws for an official connector the profile does not hold.
 */
import { h } from 'vue'
import { Button, Tag } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { Translate } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PluginTabProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import dingtalk from './assets/previews/dingtalk.svg'
import dingtalkZh from './assets/previews/dingtalk.zh.svg'
import feishu from './assets/previews/feishu.svg'
import feishuZh from './assets/previews/feishu.zh.svg'
import linear from './assets/previews/linear.svg'
import linearZh from './assets/previews/linear.zh.svg'
import notion from './assets/previews/notion.svg'
import notionZh from './assets/previews/notion.zh.svg'
import tencentDocs from './assets/previews/tencent-docs.svg'
import tencentDocsZh from './assets/previews/tencent-docs.zh.svg'
import tencentMeeting from './assets/previews/tencent-meeting.svg'
import tencentMeetingZh from './assets/previews/tencent-meeting.zh.svg'
import wecom from './assets/previews/wecom.svg'
import wecomZh from './assets/previews/wecom.zh.svg'
import type { Connector, ConnectorId } from './connectors.ts'
import type { ConnectorStatus } from './connectors-store.ts'
import type { ConnectorsLocaleKey } from './locales.ts'
import css from './ConnectorsTab.module.css'

const PREVIEWS: Readonly<Record<ConnectorId, readonly [english: string, chinese: string]>> = {
  'feishu': [feishu, feishuZh], 'wecom': [wecom, wecomZh], 'dingtalk': [dingtalk, dingtalkZh],
  'tencent-meeting': [tencentMeeting, tencentMeetingZh], 'notion': [notion, notionZh],
  'tencent-docs': [tencentDocs, tencentDocsZh], 'linear': [linear, linearZh],
}

/**
 * Show one official connector before its installation, under the crumb the Plugins page draws.
 */
export function ConnectorPage({ connector, icon, status, version, language, t, install, openPackage }: {
  readonly connector: Connector
  readonly icon: string
  readonly status: ConnectorStatus | undefined
  readonly version: string | undefined
  readonly language: string
  readonly t: Translate<ConnectorsLocaleKey>
  readonly install: PluginTabProps['install']
  readonly openPackage: PluginTabProps['openPackage']
}) {
  const { id, packageName } = connector
  const title = t(`${id}.title`)
  const [english, chinese] = PREVIEWS[id]
  const installConnector = (): void => {
    if (version === undefined) return
    install({ spec: `${packageName}@${version}`, title, version })
  }
  const open = (): void => { openPackage(packageName) }

  return h('div', { 'data-connector-page': id }, [
    h('div', { class: css.pageHead }, [
      h('span', { class: css.icon, 'aria-hidden': 'true' }, [
        h('img', { src: icon, width: 36, height: 36, alt: '' }),
      ]),
      status === 'missing' && version !== undefined
        ? h(
          Button,
          { variant: 'outline', size: 'sm', 'aria-label': t('installTitle', { name: title }), onClick: installConnector },
          { default: () => t('install') },
        )
        : null,
      status === 'installed' || status === 'enabled'
        ? h(
          Button,
          { variant: 'ghost', size: 'sm', 'aria-label': t('openTitle', { name: title }), onClick: open },
          { default: () => t('installed') },
        )
        : null,
    ]),
    h('div', { class: css.pageMain }, [
      h('div', { class: css.pageTitleRow }, [
        h('h3', { class: css.pageTitle }, title),
        status === 'missing' ? h(Tag, null, { default: () => t('notInstalled') }) : null,
      ]),
      h('p', { class: css.pageDescription }, t(`${id}.description`)),
    ]),
    h('img', {
      class: css.preview,
      src: language === 'zh' ? chinese : english,
      width: 640,
      height: 300,
      alt: t('previewTitle', { name: title }),
    }),
  ])
}
