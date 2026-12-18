import { computed, defineComponent, Fragment, h, type PropType, type VNodeChild } from 'vue'
import clsx from 'clsx'
import {
  DisclosureRow,
  IconAgentsOutlineRegular,
  IconApiOutlineRegular,
  IconBranchOutlineRegular,
  IconBrowseOutlineRegular,
  IconChecklistOutlineRegular,
  IconClockOutlineRegular,
  IconCordisPluginOutlineRegular,
  IconCursorOutlineRegular,
  IconDeliverDocRegular,
  IconEditOutlineRegular,
  IconGlobeOutlineRegular,
  IconHubOutlineRegular,
  IconQuestionOutlineRegular,
  IconSearchOutlineRegular,
  IconSkillOutlineRegular,
  IconSparkleRegular,
  TextShimmer,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ToolCallBlock } from '@deepseek-ai/dsh-client-ui-chat-vue/client'
import { localizeAutoReviewDenial } from '../models/auto-review-denial.ts'
import { sharedSubCallActivity, type SubCallActivity } from '../models/sub-call-activity.ts'
import { toolRowModel } from '../models/tool-call-model.ts'
import { stateStatus, type ToolRowProps } from './ToolRow.tsx'
import rowCss from './ToolRow.module.css'
import css from './ProgramCallRow.module.css'

const PROGRAM_ICON = () => h(IconHubOutlineRegular, { size: 14 })
const GENERIC_ACTIVITY_ICON = () => h(IconSparkleRegular, { size: 14 })

const ACTIVITY_ICONS: Record<SubCallActivity, () => VNodeChild> = {
  read: () => h(IconBrowseOutlineRegular, { size: 14 }),
  search: () => h(IconSearchOutlineRegular, { size: 14 }),
  edit: () => h(IconEditOutlineRegular, { size: 14 }),
  commands: () => h(IconApiOutlineRegular, { size: 14 }),
  web: () => h(IconGlobeOutlineRegular, { size: 14 }),
  agents: () => h(IconAgentsOutlineRegular, { size: 14 }),
  plan: () => h(IconChecklistOutlineRegular, { size: 14 }),
  questions: () => h(IconQuestionOutlineRegular, { size: 14 }),
  tasks: () => h(IconClockOutlineRegular, { size: 14 }),
  sessions: () => h(IconSearchOutlineRegular, { size: 14 }),
  computer: () => h(IconCursorOutlineRegular, { size: 14 }),
  browser: () => h(IconCursorOutlineRegular, { size: 14 }),
  messages: GENERIC_ACTIVITY_ICON,
  skills: () => h(IconSkillOutlineRegular, { size: 14 }),
  deliverables: () => h(IconDeliverDocRegular, { size: 14 }),
  plugins: () => h(IconCordisPluginOutlineRegular, { size: 14 }),
  workflows: () => h(IconBranchOutlineRegular, { size: 14 }),
}

export const ProgramCallRow = defineComponent({
  name: 'ProgramCallRow',
  inheritAttrs: false,
  props: {
    t: { type: Function as PropType<ToolRowProps['t']>, required: true },
    toolName: { type: String, required: true },
    block: { type: Object as PropType<ToolCallBlock>, required: true },
    expanded: { type: Boolean, required: true },
    collapsible: { type: Boolean, required: true },
    onToggle: { type: Function as PropType<() => void>, required: true },
  },
  setup(props, { slots }) {
    const model = computed(() => toolRowModel(props.toolName, props.block))
    const activity = computed(() => sharedSubCallActivity(props.block.subCalls))
    return () => {
      const m = model.value
      const { state } = m
      const denial = m.autoReviewDenial === null ? null : localizeAutoReviewDenial(m.autoReviewDenial, props.t)
      const description = denial === null ? m.summary : ''
      const subCallCount = props.block.subCalls.length
      let icon: import('vue').VNodeChild = PROGRAM_ICON()
      let title = props.t('tool.title.generic')
      if (subCallCount === 0) {
        if (description !== '') title = description
      } else if (activity.value !== undefined) {
        icon = ACTIVITY_ICONS[activity.value]()
        title = props.t(`tool.activity.${activity.value}`)
      }
      let stateDetail: string | null = null
      if (state === 'error') stateDetail = denial?.summary ?? props.t('row.failed')
      else if (state === 'stopped') stateDetail = props.t('row.stopped')
      const status = stateDetail === null ? stateStatus(state, props.t) : null
      const disclosed = state !== 'preparing'
      return h('div', { class: css.root, 'data-program-call': props.toolName, 'data-state': state }, [
        status !== null ? h('span', { class: rowCss.visuallyHidden }, [status]) : null,
        h(
          DisclosureRow,
          {
            titleClassName: subCallCount === 0 ? css.description : undefined,
            icon,
            title,
            running: state === 'running' || state === 'preparing',
            open: props.expanded && disclosed,
            expandable: disclosed && props.collapsible,
            expandOnRowClick: true,
            keepContentWhenOpen: true,
            onToggle: props.onToggle,
            collapsedContent: h(Fragment, null, [
              subCallCount > 1 ? h(TextShimmer, { className: css.count ?? '' }, { default: () => `×${subCallCount}` }) : null,
              subCallCount > 0 && description !== ''
                ? [
                    h('span', { class: rowCss.sep, 'data-shimmer-decoration': '', 'aria-hidden': 'true' }),
                    h(TextShimmer, { className: css.description ?? '' }, { default: () => description }),
                  ]
                : null,
              stateDetail !== null
                ? [
                    h('span', { class: rowCss.sep, 'data-shimmer-decoration': '', 'aria-hidden': 'true' }),
                    h(
                      TextShimmer,
                      {
                        className: clsx(
                          css.detail,
                          state === 'error' && rowCss.errorSummary,
                          state === 'stopped' && rowCss.stoppedSummary,
                        ),
                      },
                      { default: () => stateDetail },
                    ),
                  ]
                : null,
            ]),
          },
          { default: () => slots.default?.() },
        ),
      ])
    }
  },
})
