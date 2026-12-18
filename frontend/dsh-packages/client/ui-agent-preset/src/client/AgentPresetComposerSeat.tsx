/** The agent-preset chip in the composer tool row of a started Session. */
import { computed, defineComponent, h, watch } from 'vue'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation-vue/client'
import type {} from '@deepseek-ai/dsh-agent-preset-registry/types'
import type { AgentPresetSeatInjected } from './AgentPresetSeat.tsx'
import { presetDisplayText } from './locales.ts'
import { PresetPicker } from './PresetPicker.tsx'
import css from './AgentPresetComposerSeat.module.css'

export interface AgentPresetComposerSeatInjected extends AgentPresetSeatInjected {
  hooks: AgentPresetSeatInjected['hooks'] & {
    composerNoticeDismissed: ObservableSnapshot<boolean>
    composerNoticeYielded: ObservableSnapshot<readonly SessionId[]>
  }
  dismissComposerNotice: () => void
  yieldComposerNotice: () => void
}

export type AgentPresetComposerSeatProps =
  PropsRuntime<'conversation.input.left'>
  & PropsLocale<'settings.agentPreset'>
  & InjectFace<AgentPresetComposerSeatInjected>

export const AgentPresetComposerSeat = defineComponent((props: AgentPresetComposerSeatProps) => {
  const developerTools = props.useDeveloperTools(value => value)
  const noticeDismissed = props.useComposerNoticeDismissed(value => value)
  const noticeYielded = props.useComposerNoticeYielded(sessions => sessions.includes(props.sessionId))
  const state = props.useAgentPresetSeat(snapshot => snapshot)
  const main = props.useSessionRetainInfo(info => (info?.retainedBy.mainView ?? 0) > 0)
  const sessionOffered = props.useSessions((sessions) => {
    const values = sessions.byId[props.sessionId]?.projectionValues
    return values?.sessionListMetadata?.blank === false && values.agentPresetSelectable === true
  })
  const offered = computed(() => sessionOffered.value && main.value)

  watch(offered, (val) => {
    if (val) void props.load()
  }, { immediate: true })

  const pick = (id: string): Promise<string | undefined> => {
    props.dismissComposerNotice()
    return props.select(id)
  }

  return () => {
    if (!offered.value) return null
    const s = state.value
    const chosen = s.options.find(option => option.id === s.current)
    const name = chosen === undefined ? s.current : presetDisplayText(chosen, props.t).name
    const namesOfferedPresets = s.options.some(option => option.id === 'standard')
      && s.options.some(option => option.id === 'chat')
    return h(PresetPicker, {
      state: s,
      developerTools: developerTools.value,
      select: pick,
      dismissRefusal: props.dismissRefusal,
      hint: props.t('composerSeatHint'),
      triggerLabel: props.t('composerSeatLabel', { name }),
      side: 'top',
      classes: { trigger: css.seat, icon: css.seatIcon, label: css.seatLabel, chevron: css.chevron },
      label: name,
      notice: noticeDismissed.value || !namesOfferedPresets || noticeYielded.value
        ? undefined
        : {
            title: props.t('composerNoticeTitle'),
            body: props.t('composerNoticeBody'),
            closeLabel: props.t('close'),
            onClose: props.dismissComposerNotice,
            onYield: props.yieldComposerNotice,
          },
      t: props.t,
    })
  }
}, {
  props: [
    'sessionId', 'useSessions', 'useSessionRetainInfo', 'load', 'select', 'dismissRefusal',
    'dismissComposerNotice', 'yieldComposerNotice', 'useAgentPresetSeat', 'useDeveloperTools',
    'useComposerNoticeDismissed', 'useComposerNoticeYielded', 't',
  ],
  inheritAttrs: false,
})
