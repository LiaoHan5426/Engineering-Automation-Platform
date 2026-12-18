/** Session panel row: the execution host the Session's tool calls run on now. */
import { defineComponent, h } from 'vue'
import { IconHubOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-session-panel-vue/client'
import type {} from '@deepseek-ai/dsh-working-directory/types'
import type { ExecHostFace } from './controller.ts'
import type { NS } from './locales.ts'
import css from './ExecHostRow.module.css'

export type ExecHostRowInjected = Pick<ExecHostFace, 'hooks' | 'ensure'>

export type ExecHostRowProps =
  PropsRuntime<'conversation.session.panel.environment.row'>
  & InjectFace<ExecHostRowInjected>
  & PropsLocale<typeof NS>

export const ExecHostRow = defineComponent((props: ExecHostRowProps) => {
  const selection = props.useProjection('workingDirectoryHost')
  const snapshot = props.useExecHost(value => value)
  props.ensure()
  return () => {
    const s = snapshot.value
    if (s.status !== 'ready') return null
    const { hosts } = s.state
    const sel = selection.value
    if (sel == null && hosts.length === 0) return null
    let name = props.t('label')
    let tip = props.t('tipLocal')
    let directory: string | undefined
    if (sel != null) {
      const listed = hosts.find(host => host.handle === sel.id)
      name = listed === undefined ? sel.id : listed.displayName
      tip = listed === undefined
        ? props.t('tipStale', { handle: sel.id, cwd: sel.cwd })
        : props.t('tipHost', { host: listed.displayName, cwd: sel.cwd })
      directory = sel.cwd
    }
    return h('div', { 'data-session-panel-row': '', 'data-session-panel-exec-host': '' }, [
      h('span', { 'data-row-part': 'body' }, [
        h('span', { 'data-row-part': 'icon', 'aria-hidden': 'true' }, [h(IconHubOutlineRegular, { size: 16 })]),
        h('span', { 'data-row-part': 'content' }, [
          h(Tooltip, { label: tip, side: 'left', delayMs: 500 }, {
            default: () => h('span', { class: css.place, tabindex: 0 }, [
              h('span', { class: css.name }, name),
              directory !== undefined ? h('span', { class: css.directory }, directory) : null,
            ]),
          }),
        ]),
      ]),
    ])
  }
}, { props: ['useProjection', 'useExecHost', 'ensure', 't'], inheritAttrs: false })
