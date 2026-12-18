/**
 * A tab's body from the embedder's renderer, shared by every layout.
 */
import { defineComponent, type DefineComponent, type PropType } from 'vue'
import type { TabRenderer } from '../contract/adapter.ts'
import type { TabRecord } from '../contract/types.ts'

export interface TabBodyProps {
  readonly tab: TabRecord
  readonly renderTab: TabRenderer
}

/** One tab's body, re-rendered only when `renderTab` or `tab` changes. */
export const TabBody: DefineComponent<TabBodyProps> = defineComponent({
  name: 'TabBody',
  props: {
    tab: { type: Object as PropType<TabRecord>, required: true },
    renderTab: { type: Function as PropType<TabRenderer>, required: true },
  },
  setup(props) {
    return () => props.renderTab(props.tab)
  },
}) as unknown as DefineComponent<TabBodyProps>
