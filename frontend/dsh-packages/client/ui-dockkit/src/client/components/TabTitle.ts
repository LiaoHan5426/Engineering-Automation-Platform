/** Title content shared by strip chips and floating-panel headers. */
import { defineComponent, h, type DefineComponent } from 'vue'
import css from './dockkit.module.css'

/** The chip stylesheet fades the trailing edge without measuring the title. */
export const TabTitle: DefineComponent<Record<string, never>> = defineComponent((_, { slots }) => {
  return () => h('span', { class: css.tabTitle, 'data-dockkit-tab-title': '' }, slots.default?.())
}, {
  name: 'TabTitle',
}) as unknown as DefineComponent<Record<string, never>>
