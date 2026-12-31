/** The right-Sidebar resource tab that shows one change request's review detail without a Session binding. */
import { defineComponent, Fragment, h } from 'vue'
import type { PropType } from 'vue'
import clsx from 'clsx'
import type {
  PropsLocale, PropsRenderFactories, PropsRuntime,
} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right-vue/client'
import { ChangeRequestGlyph } from './glyphs.tsx'
import { parseReviewAddress, reviewTitle } from './review-address.ts'
import type { NS } from './locales.ts'
import css from './Forge.module.css'
import pageCss from './review-page/ReviewPage.module.css'

/** Props of the review tab body. */
export type ReviewTabBodyProps = PropsRuntime<'sidebar.right.pane.tab'> & PropsRenderFactories

/** Props of the review tab title. */
export type ReviewTabTitleProps = Pick<PropsRuntime<'sidebar.right.pane.tab.title'>, 'useTabInfo'> & PropsLocale<typeof NS>

/**
 * Render the detail of the change request the tab's address names.
 */
export const ReviewTabBody = defineComponent({
  name: 'ReviewTabBody',
  props: {
    useTabInfo: { type: Function as PropType<ReviewTabBodyProps['useTabInfo']>, required: true },
    renderFactorySlot: { type: Function as PropType<ReviewTabBodyProps['renderFactorySlot']>, required: true },
  },
  setup(props) {
    const tabInfo = props.useTabInfo()
    return () => {
      const { tab } = tabInfo.value
      const url = parseReviewAddress(tab.contentId)
      if (url === undefined) {
        throw new Error(`forge-panel: not a review address "${tab.contentId}"`)
      }
      return h('div', { class: clsx(pageCss.root, pageCss.resource), 'data-forge-review-resource': '' }, [
        props.renderFactorySlot('forge.review.detail', { url, placement: 'tab', visible: tab.visible, tabId: tab.id }),
      ])
    }
  },
})

/**
 * Render the chip title of a review tab.
 */
export const ReviewTabTitle = defineComponent({
  name: 'ReviewTabTitle',
  props: {
    useTabInfo: { type: Function as PropType<ReviewTabTitleProps['useTabInfo']>, required: true },
    t: { type: Function as PropType<ReviewTabTitleProps['t']>, required: true },
  },
  setup(props) {
    const tabInfo = props.useTabInfo()
    return () => {
      const { tab } = tabInfo.value
      const url = parseReviewAddress(tab.contentId)
      return h(Fragment, null, [
        h('span', { class: css.titleIcon }, [
          h(ChangeRequestGlyph, { tone: 'open', tinted: false, size: 16 }),
        ]),
        h('span', { class: css.titleText }, url === undefined ? tab.title : reviewTitle(url, props.t)),
      ])
    }
  },
})
