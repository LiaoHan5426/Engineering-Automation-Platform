/** Clipboard feedback that survives closing the settings panel. */
import { defineComponent, h, type DefineComponent } from 'vue'
import { IconWarningOutlineMedium, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { LoginLinkFace } from './login-link-controller.ts'
import { asRef } from './vue-hook.ts'

export type LoginLinkToastProps = PropsRuntime<'shell.overlay'> & InjectFace<LoginLinkFace> & PropsLocale<'remoteConnection'>

/**
 * Present successful and failed clipboard writes outside the settings panel.
 * @param props - renderer-bound feedback, dismissal action, and localized copy.
 * @returns the latest clipboard toast, or nothing.
 */
export const LoginLinkToast: DefineComponent<LoginLinkToastProps> = defineComponent((props: LoginLinkToastProps) => {
  const linkRef = asRef(props.useLoginLink(state => state))
  return () => {
    const { notice, sequence } = linkRef.value
    if (notice === null) return null
    return h(Toast, {
      key: sequence,
      text: props.t(notice),
      onDone: () => { props.dismissCopyNotice(sequence) },
      ...(notice === 'linkCopied' ? { tone: 'success' as const } : { icon: h(IconWarningOutlineMedium) }),
    })
  }
}, {
  name: 'LoginLinkToast',
  props: ['useLoginLink', 'dismissCopyNotice', 't'],
}) as unknown as DefineComponent<LoginLinkToastProps>
