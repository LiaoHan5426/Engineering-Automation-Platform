/** Approval controls and persistent outcome notices, independent of Cordis contexts. */
import { computed, defineComponent, h, shallowRef, useId, type DefineComponent, type PropType } from 'vue'
import { Button, IconWarningOutlineMedium, StateDot, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, LocaleKeysOf, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-resources/client'
import type { RemoteConnectionContentProps } from './slots.ts'
import type {} from '@deepseek-ai/dsh-client-ui-layout-vue/client'
import type { PairingDecision, PairingRequestId, PendingPairingRequest } from '../types.ts'
import type { ApprovalState } from './pairing-approval.ts'
import type {} from './pairing-resource.ts'
import css from './PairingRequests.module.css'
import card from './RemoteConnectionSection.module.css'
import { asRef } from './vue-hook.ts'

/** Owner operations and mutation state bound by the client plugin. */
export interface PairingInjected {
  readonly hooks: { readonly approval: ObservableSnapshot<ApprovalState> }
  /** @param id - selected request. @param decision - allow or deny. @returns after the operation settles. */
  decide: (id: PairingRequestId, decision: PairingDecision) => Promise<void>
  /** Dismiss the latest approval outcome. */
  dismiss: () => void
}

type Face = InjectFace<PairingInjected> & PropsLocale<'remoteConnection'>
export type PairingRequestsProps = Pick<RemoteConnectionContentProps, 'useResource'> & Face
export type PairingToastProps = PropsRuntime<'shell.overlay'> & Face

const PairingRequestRow = defineComponent({
  name: 'PairingRequestRow',
  props: {
    request: { type: Object as PropType<PendingPairingRequest>, required: true },
    busy: { type: Boolean, required: true },
    decide: { type: Function as PropType<PairingInjected['decide']>, required: true },
    t: { type: Function as PropType<Face['t']>, required: true },
  },
  setup(props) {
    return () => h('div', { class: css.request }, [
      h('div', { class: css.details }, [
        h('div', { class: css.identity }, [
          h('span', { class: css.label }, [props.t('pairing.code')]),
          h('code', { class: css.code }, [`${props.request.code.slice(0, 4)} ${props.request.code.slice(4)}`]),
        ]),
        h('p', { class: css.sourceIp }, [
          h('span', null, [props.t('pairing.sourceIp')]),
          h('span', null, [props.request.sourceIp ?? props.t('pairing.sourceIpUnknown')]),
        ]),
      ]),
      h('div', { class: `${card.cardActions} ${css.actions}` }, [
        h(Button, {
          variant: 'primary',
          size: 'sm',
          disabled: props.busy,
          onClick: () => { void props.decide(props.request.id, 'allow') },
        }, { default: () => [props.t('pairing.approve')] }),
        h(Button, {
          variant: 'outline',
          size: 'sm',
          disabled: props.busy,
          onClick: () => { void props.decide(props.request.id, 'deny') },
        }, { default: () => [props.t('pairing.deny')] }),
      ]),
    ])
  },
})

/**
 * Render pending request codes and connection source IP addresses within Remote connection settings.
 * @param props - standard resource hook, owner actions, mutation state and localized copy.
 * @returns the approval card with live requests or feedback about the list read.
 */
export const PairingRequests: DefineComponent<PairingRequestsProps> = defineComponent((props: PairingRequestsProps) => {
  const title = useId()
  const retry = shallowRef(0)
  const resourceUri = computed(() => `dsh-resource://device-pairing/requests?retry=${String(retry.value)}`)
  const requestsRef = asRef(props.useResource<'device-pairing'>(resourceUri as unknown as string))
  const busyRef = asRef(props.useApproval(value => value.busy))
  const retryRequests = () => { retry.value += 1 }
  return () => {
    const requests = requestsRef.value
    const busy = busyRef.value
    const pendingRequests = requests.status === 'live' ? requests.value?.requests : undefined
    const hasRequests = pendingRequests !== undefined && pendingRequests.length > 0
    return h('section', { class: `${card.card} ${css.section}`, 'aria-labelledby': title }, [
      h('header', { class: card.cardHeader }, [
        h('h3', { class: card.methodTitle, id: title }, [props.t('pairing.title')]),
      ]),
      h('p', { class: card.description }, [props.t('pairing.description')]),
      hasRequests && h('div', { class: card.caution, role: 'note' }, [
        h('span', { class: card.cautionIcon, 'aria-hidden': 'true' }, [h(IconWarningOutlineMedium)]),
        h('p', { class: card.warning }, [props.t('pairing.permission')]),
      ]),
      requests.status === 'loading' && h('div', { class: css.empty, role: 'status', 'aria-label': props.t('pairing.loading') }, [
        h(StateDot, { state: 'ongoing' }),
      ]),
      (requests.status === 'failed' || requests.status === 'none') && h('div', { class: css.notice }, [
        h('p', { class: css.error, role: 'alert' }, [props.t('pairing.readFailed')]),
        h(Button, { variant: 'outline', size: 'sm', onClick: retryRequests }, { default: () => [props.t('pairing.retry')] }),
      ]),
      ...(pendingRequests?.map((request: PendingPairingRequest) => h(PairingRequestRow, {
        key: request.id,
        request,
        busy,
        decide: props.decide,
        t: props.t,
      })) ?? []),
    ])
  }
}, {
  name: 'PairingRequests',
  props: ['useResource', 'useApproval', 'decide', 't'],
}) as unknown as DefineComponent<PairingRequestsProps>

/**
 * Announce the decision even when the owner has closed Settings.
 * @param props - mutation state, notice dismissal and localized copy.
 * @returns the current toast, or nothing.
 */
export const PairingToast: DefineComponent<PairingToastProps> = defineComponent((props: PairingToastProps) => {
  const stateRef = asRef(props.useApproval(value => value))
  return () => {
    const state = stateRef.value
    if (state.notice === null) return null
    return h(Toast, {
      key: state.sequence,
      text: props.t(`pairing.${state.notice}` as LocaleKeysOf<'remoteConnection'>),
      onDone: props.dismiss,
      ...(state.notice === 'approved' || state.notice === 'denied' ? { tone: 'success' as const } : {}),
    })
  }
}, {
  name: 'PairingToast',
  props: ['useApproval', 'dismiss', 't'],
}) as unknown as DefineComponent<PairingToastProps>
