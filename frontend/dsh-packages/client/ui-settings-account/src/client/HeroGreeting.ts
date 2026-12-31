import { defineComponent, h } from 'vue'
import type { HocShare, InjectFace, PropsLocale, SlotMap } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation-vue/client'
import type { AccountSectionInjected } from './AccountSection.ts'
import type { AccountKey } from './locales.ts'
import css from './HeroGreeting.module.css'

export type HeroGreetingInjected = { hooks: Pick<AccountSectionInjected['hooks'], 'account'> }
type Props = PropsLocale<'settings.account'> & InjectFace<HeroGreetingInjected> & HocShare<SlotMap['conversation.hero.headline']>

const daytime = ['greetingCreateToday', 'greetingDeepDive', 'greetingWelcomeBack'] as const
function greetingAt(at: Date): AccountKey | undefined {
  if (at.getSeconds() % 10 >= 3) return undefined
  const hour = at.getHours()
  if (hour < 5) return 'greetingLateNight'
  if (hour < 11) return 'greetingMorning'
  if (hour < 18) return daytime[at.getMinutes() % daytime.length]
  return 'greetingEvening'
}

export const HeroGreeting = defineComponent((props: Props, { slots }) => {
  const greeting = greetingAt(new Date())
  const signedIn = props.useAccount(snapshot => snapshot.view?.status === 'credential-stored')
  return () => greeting && signedIn.value
    ? h('span', { class: css.greeting }, props.t(greeting))
    : slots.default?.()
}, { name: 'HeroGreeting', props: ['t', 'useAccount'], inheritAttrs: false })
