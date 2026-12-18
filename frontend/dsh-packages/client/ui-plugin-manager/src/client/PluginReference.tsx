/** Read-only plugin reference chip in sent user text. */
import { defineComponent, h } from 'vue'
import type { UserTextNodeProps } from '@deepseek-ai/dsh-client-ui-conversation-vue/client'
import { PluginArtworkDefault, Tag } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {} from './plugin-reference.ts'
import css from './PluginReference.module.css'

export const PluginReference = defineComponent<UserTextNodeProps<'plugin'>>((props) => {
  return () => h('span', { class: css.chip, title: props.raw }, [
    h(Tag, { tone: 'neutral' }, {
      default: () => h('span', { class: css.content }, [
        h(PluginArtworkDefault, { size: 14 }),
        h('span', null, props.node.data.label),
      ]),
    }),
  ])
}, { props: ['node', 'raw', 'range'] as never, inheritAttrs: false })
