/** The Connectors tab action that imports the MCP servers of Codex and Claude Code, with its dialog. */
import { defineComponent, Fragment, h } from 'vue'
import type { PropType } from 'vue'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ImportServersFace } from './import-store.ts'
import { ImportServersDialog } from './ImportServersDialog.tsx'
import css from './CustomServers.module.css'

/** Action props. */
export type ImportServersActionProps = PropsRuntime<'connectors.actions'> & PropsLocale<'connectors'> & InjectFace<ImportServersFace>

/**
 * Offer the import of the MCP servers of Codex and Claude Code among the tab's actions.
 */
export const ImportServersAction = defineComponent({
  name: 'ImportServersAction',
  inheritAttrs: false,
  props: {
    t: { type: Function as PropType<ImportServersActionProps['t']>, required: true },
    openImport: { type: Function as PropType<ImportServersActionProps['openImport']>, required: true },
    retryScan: { type: Function as PropType<ImportServersActionProps['retryScan']>, required: true },
    importPicked: { type: Function as PropType<ImportServersActionProps['importPicked']>, required: true },
    closeImport: { type: Function as PropType<ImportServersActionProps['closeImport']>, required: true },
    useCustomServers: { type: Function as PropType<ImportServersActionProps['useCustomServers']>, required: true },
    useImports: { type: Function as PropType<ImportServersActionProps['useImports']>, required: true },
  },
  setup(props) {
    const unavailable = props.useCustomServers(state => state.status === 'unavailable')
    const imports = props.useImports(state => state)

    return () => {
      if (unavailable.value) return null
      return h(Fragment, null, [
        h(Button, { variant: 'outline', size: 'sm', className: css.addServer, onClick: props.openImport }, { default: () => props.t('import.action') }),
        imports.value.phase === 'closed'
          ? null
          : h(ImportServersDialog, {
            state: imports.value,
            t: props.t,
            onRetry: props.retryScan,
            onImport: props.importPicked,
            onClose: props.closeImport,
          }),
      ])
    }
  },
})
