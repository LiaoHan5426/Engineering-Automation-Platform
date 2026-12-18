/** The IM bundle's section on its Plugins detail page: how many bots exist and the way to the IM bots page. */
import { defineComponent, h, onBeforeUnmount, onMounted } from 'vue'
import type { PropType } from 'vue'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type { ImBotsState } from './model.ts'
import type { NS } from './locales.ts'
import css from './BotsPage.module.css'

/** What the summary's registration supplies. */
export interface BundleSummaryInjected {
  readonly hooks: { readonly imBots: HostObservable<ImBotsState> }
  readonly watch: () => () => void
  readonly openPage: () => void
}

/** Props the `plugins.bundle.config` slot renders the summary with. */
export type BundleSummaryProps = PropsRuntime<'plugins.bundle.config'> & PropsLocale<typeof NS> & InjectFace<BundleSummaryInjected>

/**
 * Show the bot count and a button that opens the IM bots page.
 */
export const BundleSummary = defineComponent({
  name: 'BundleSummary',
  props: {
    t: { type: Function as PropType<BundleSummaryProps['t']>, required: true },
    useImBots: { type: Function as PropType<BundleSummaryProps['useImBots']>, required: true },
    watch: { type: Function as PropType<BundleSummaryProps['watch']>, required: true },
    openPage: { type: Function as PropType<BundleSummaryProps['openPage']>, required: true },
  },
  setup(props) {
    const count = props.useImBots(state => state.snapshot?.bots.length)
    let stop: (() => void) | undefined
    onMounted(() => { stop = props.watch() })
    onBeforeUnmount(() => { stop?.() })

    return () =>
      h('div', { class: css.summary }, [
        h('div', { class: css.summaryHead }, [
          h('h4', null, props.t('summaryTitle')),
          count.value === undefined ? null : h('span', { class: css.summaryCount }, props.t('summaryCount', { count: String(count.value) })),
        ]),
        h('div', { class: css.summaryRow }, [
          h('p', null, props.t('summaryText')),
          h(Button, { variant: 'outline', size: 'sm', className: css.summaryAction, onClick: props.openPage }, { default: () => props.t('openPage') }),
        ]),
      ])
  },
})
