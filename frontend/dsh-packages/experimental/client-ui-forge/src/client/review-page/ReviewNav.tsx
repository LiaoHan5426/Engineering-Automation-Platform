/** The review page's navigation row: its glyph, and the number of change requests that ask the user for a review. */
import { defineComponent, h } from 'vue'
import type { PropType } from 'vue'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-vue/client'
import { ChangeRequestGlyph } from '../glyphs.tsx'
import type { NS } from '../locales.ts'
import type { StreamSnapshot } from '../source.ts'
import css from './ReviewPage.module.css'

/**
 * Draw the change request glyph at the size the sidebar asks for; the sidebar names the row.
 */
export function ReviewNavIcon({ size }: PropsRuntime<'sidebar.panellist'>) {
  return h(ChangeRequestGlyph, { tone: 'open', tinted: false, size })
}

/** Business face of the navigation count. */
export interface ReviewNavCountInjected {
  readonly hooks: { readonly count: HostObservable<StreamSnapshot<number | null>> }
}

/** Full props of the navigation count. */
export type ReviewNavCountProps = PropsRuntime<'sidebar.panellist.trailing'> & InjectFace<ReviewNavCountInjected> & PropsLocale<typeof NS>

const MAX_SHOWN = 99

/**
 * Render the number of change requests that ask the user for a review.
 */
export const ReviewNavCount = defineComponent({
  name: 'ReviewNavCount',
  props: {
    useCount: { type: Function as PropType<ReviewNavCountProps['useCount']>, required: true },
    wide: { type: Boolean, required: true },
    t: { type: Function as PropType<ReviewNavCountProps['t']>, required: true },
  },
  setup(props) {
    const count = props.useCount(snapshot => snapshot.state)
    return () => {
      const value = count.value
      if (value === null || value === 0) return null
      return h('span', { class: css.navCount, 'data-wide': props.wide ? '' : undefined }, [
        h('span', { 'aria-hidden': 'true' }, value > MAX_SHOWN ? `${MAX_SHOWN}+` : value),
        h('span', { class: css.visuallyHidden }, props.t('reviewPage.countAria', { count: value })),
      ])
    }
  },
})
