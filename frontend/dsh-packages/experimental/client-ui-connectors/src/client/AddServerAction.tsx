/** The Connectors tab action that opens the form of a new custom MCP server. */
import { defineComponent, h } from 'vue'
import type { PropType } from 'vue'
import { Button, IconPlusOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { CustomServersFace } from './custom-servers-store.ts'
import css from './CustomServers.module.css'

/** Action props: the tab's view change, the dictionary, and the injected face. */
export type AddServerActionProps = PropsRuntime<'connectors.actions'> & PropsLocale<'connectors'> & InjectFace<CustomServersFace>

/**
 * Offer the form of a new custom MCP server among the tab's actions.
 */
export const AddServerAction = defineComponent({
  name: 'AddServerAction',
  props: {
    t: { type: Function as PropType<AddServerActionProps['t']>, required: true },
    setView: { type: Function as PropType<AddServerActionProps['setView']>, required: true },
    useCustomServers: { type: Function as PropType<AddServerActionProps['useCustomServers']>, required: true },
  },
  setup(props) {
    const unavailable = props.useCustomServers(state => state.status === 'unavailable')
    const openForm = (): void => { props.setView({ kind: 'new' }) }

    return () => {
      if (unavailable.value) return null
      return h(
        Button,
        {
          variant: 'primary',
          size: 'sm',
          className: css.addServer,
          icon: h(IconPlusOutlineRegular, { size: 13 }),
          onClick: openForm,
        },
        { default: () => props.t('custom.add') },
      )
    }
  },
})
