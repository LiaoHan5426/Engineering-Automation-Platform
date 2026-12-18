/** Import failures rendered outside the settings dialog so closing it does not hide the report. */
import { defineComponent, h } from 'vue'
import { IconWarningOutlineRegular, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HostObservable, InjectFace, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout-vue/client'

export interface ImportFailureNotice {
  readonly text: string
  readonly sequence: number
}

export interface ImportToastInjected {
  readonly hooks: { readonly importFailure: HostObservable<ImportFailureNotice | null> }
  readonly dismiss: () => void
}

export const ImportToast = defineComponent((props: PropsRuntime<'shell.overlay'> & InjectFace<ImportToastInjected>) => {
  const failure = props.useImportFailure(value => value)
  return () => {
    const current = failure.value
    if (current === null) return null
    return h(Toast, {
      key: current.sequence,
      text: current.text,
      icon: h(IconWarningOutlineRegular),
      holdMs: 5000,
      onDone: props.dismiss,
    })
  }
}, { props: ['useImportFailure', 'dismiss'], inheritAttrs: false })
