/** Session panel row: the execution host the Session's tool calls run on now. */
import { defineComponent, h } from 'vue'
import { IconHubOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-session-panel-vue/client'
import type {} from '@deepseek-ai/dsh-working-directory/types'
import type { ExecHostListFace } from './hosts.ts'
import mark from './ExecHostMark.module.css'
import type { NS } from './locales.ts'
import css from './ExecHostRow.module.css'

export type ExecHostRowInjected = ExecHostListFace

export type ExecHostRowProps =
  PropsRuntime<'conversation.session.panel.environment.row'>
  & InjectFace<ExecHostRowInjected>
  & PropsLocale<typeof NS>

const fields = ['useProjection', 'useExecHosts', 'useExecHostsStatus', 't'] as const

function useHost(props: Pick<ExecHostRowProps, typeof fields[number]>) {
  const selection = props.useProjection('workingDirectoryHost')
  const hosts = props.useExecHosts(value => value)
  const status = props.useExecHostsStatus(value => value)
  return () => {
    const sel = selection.value
    const pending = status.value === 'pending'
    if (sel === undefined || (sel === null && !hosts.value.length)) return null
    if (sel === null) return { pending, name: props.t('label'), tip: props.t('tipLocal'), directory: undefined }
    const listed = hosts.value.find(host => host.handle === sel.id)
    const name = listed?.displayName ?? sel.id
    const tip = !listed && status.value === 'listed'
      ? props.t('tipStale', { handle: sel.id, cwd: sel.cwd })
      : props.t('tipHost', { host: name, cwd: sel.cwd })
    return { pending, name, tip, directory: sel.cwd }
  }
}

export const ExecHostMark = defineComponent((props: Pick<ExecHostRowProps, typeof fields[number]>) => {
  const read = useHost(props)
  return () => {
    const host = read()
    if (host?.directory === undefined) return null
    return h(Tooltip, { label: host.tip, side: 'top', delayMs: 500, maxWidth: 360, portal: true, disabled: host.pending }, {
      default: () => h('span', { class: mark.mark, 'data-exec-host-mark': '' }, [
        h('span', { class: mark.host, 'aria-hidden': 'true' }, [
          h('span', { class: mark.glyph }, [h(IconHubOutlineRegular, { size: 16 })]),
          !host.pending && h('span', { class: mark.name }, host.name),
        ]),
        !host.pending && h('span', { class: mark.spoken }, props.t('markLabel', { host: host.name })),
        h('span', { class: mark.separator }),
      ]),
    })
  }
}, { props: [...fields], inheritAttrs: false })

export const ExecHostRow = defineComponent((props: ExecHostRowProps) => {
  const read = useHost(props)
  return () => {
    const host = read()
    if (!host || host.pending) return null
    const { name, tip, directory } = host
    return h('div', { 'data-session-panel-row': '', 'data-session-panel-exec-host': '' }, [
      h('span', { 'data-row-part': 'body' }, [
        h('span', { 'data-row-part': 'icon', 'aria-hidden': 'true' }, [h(IconHubOutlineRegular, { size: 16 })]),
        h('span', { 'data-row-part': 'content' }, [
          h(Tooltip, { label: tip, side: 'left', delayMs: 500, openOnClick: true }, {
            default: () => h('span', { class: css.place, tabindex: 0 }, [
              h('span', { class: css.name }, name),
              directory !== undefined ? h('span', { class: css.directory }, directory) : null,
            ]),
          }),
        ]),
      ]),
    ])
  }
}, { props: [...fields], inheritAttrs: false })
