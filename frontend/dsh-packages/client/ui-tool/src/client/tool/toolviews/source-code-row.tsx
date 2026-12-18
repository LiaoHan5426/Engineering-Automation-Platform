import type { Context } from '@deepseek-ai/cordis'
import { defineComponent, h } from 'vue'
import { IconCodeOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ToolCallViewProps } from '../../contract/slots.ts'
import { formatResultImage, toolRowModel } from '../models/tool-call-model.ts'
import { ToolRow } from '../components/ToolRow.tsx'
import { CONVERSATION_NS as NS } from '../../locale.ts'

type SourceCodeRowProps = ToolCallViewProps & PropsLocale<'conversation'>

export const SourceCodeRow = defineComponent(
  (props: SourceCodeRowProps) => {
    return () => {
      const model = toolRowModel(props.toolName, props.block, undefined, undefined, (image) =>
        formatResultImage(image, props.t),
      )
      return h(ToolRow, {
        useDisclosure: props.useDisclosure,
        t: props.t,
        variant: model.variant,
        toolName: props.toolName,
        icon: h(IconCodeOutlineRegular, { size: 14 }),
        title: props.t(model.titleKey),
        summary: '',
        bodyRaw: model.bodyRaw,
        output: model.output,
        errorSummary: model.errorSummary,
        state: model.state,
        inspect: props.inspect,
      })
    }
  },
  { name: 'SourceCodeRow', inheritAttrs: false, props: ['toolName', 'block', 'inspect', 'useDisclosure', 't'] },
)

export const sourceCodeToolview = {
  name: 'source-code-toolview',
  inject: ['slots'],
  apply(ctx: Context): void {
    ctx.slots.inject('tool.call.toolview', function* () {
      yield ctx.slots.register({ name: 'tool.call.toolview', key: 'run_code', locale: NS }, SourceCodeRow)
      yield ctx.slots.register({ name: 'tool.call.toolview', key: 'cua_run_code', locale: NS }, SourceCodeRow)
    })
  },
}
