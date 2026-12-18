/** Display-only command references; command execution stays with the original command input. */
import type { UserTextNodeProps } from '@deepseek-ai/dsh-client-ui-conversation-vue/client'
import { ReferenceChip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { h } from 'vue'

/**
 * Render one confirmed command token without adding an activation action.
 * @param props - resolved command node and its original spelling.
 * @returns a noninteractive inline command chip.
 */
export function GoalCommandReference({ node, raw }: UserTextNodeProps<'command'>) {
  return h(ReferenceChip, { appearance: 'command', label: `/${node.data.name}`, title: raw })
}
