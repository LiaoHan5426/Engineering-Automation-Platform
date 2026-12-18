/** The button the forge surfaces use to copy a host's sign-in command. */
import { h } from 'vue'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ButtonVariant } from '@deepseek-ai/dsh-client-ui-primitives/client'

/**
 * Copy one host command through the caller's clipboard channel.
 */
export function CopyCommandButton({ command, copyText, label, ariaLabel, variant = 'outline' }: {
  readonly command: string
  readonly copyText: (text: string) => void
  readonly label: string
  readonly ariaLabel?: string | undefined
  readonly variant?: ButtonVariant | undefined
}) {
  return h(
    Button,
    { size: 'sm', variant, 'aria-label': ariaLabel, onClick: () => { copyText(command) } },
    { default: () => label },
  )
}
