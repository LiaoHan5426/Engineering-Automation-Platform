/** Access address, QR login, and pairing approvals for browser sign-in. */
import { defineComponent, h, type DefineComponent } from 'vue'
import { Button, IconWarningOutlineMedium, StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { RemoteConnectionContentProps } from './slots.ts'
import { PairingRequests } from './PairingRequests.ts'
import { QRCodeSVG } from './QRCodeSVG.ts'
import css from './RemoteConnectionSection.module.css'
import { asRef } from './vue-hook.ts'

/** Renderer-derived section data, localized copy, and actions. */
export type RemoteConnectionSectionProps = RemoteConnectionContentProps & PropsLocale<'remoteConnection'>

const CredentialWarning = (props: PropsLocale<'remoteConnection'> & { http: boolean; method: 'qr' | 'link' }) =>
  h('div', { class: css.caution }, [
    h('span', { class: css.cautionIcon, 'aria-hidden': 'true' }, [h(IconWarningOutlineMedium)]),
    h('div', { class: css.cautionBody }, [
      h('p', { class: css.cautionTitle }, [props.t(props.method === 'qr' ? 'warningTitle' : 'linkWarningTitle')]),
      h('p', { class: css.warning }, [props.t(props.method === 'qr' ? 'warning' : 'linkWarning')]),
      props.http && h('p', { class: css.warning }, [props.t('httpWarning')]),
    ]),
  ])

const ConnectionNotice = defineComponent((props: Pick<RemoteConnectionSectionProps, 't' | 'useRemoteConnection'>) => {
  const deploymentRef = asRef(props.useRemoteConnection(state => state.deployment))
  return () => {
    const deployment = deploymentRef.value
    if (deployment === null) return null
    if (deployment.availability === 'available') return h('p', { class: css.intro }, [props.t('addressDescription')])
    const [message, ...steps] = props.t(deployment.availability).split('\n')
    return h('div', { class: css.caution, role: 'status' }, [
      h('span', { class: css.cautionIcon, 'aria-hidden': 'true' }, [h(IconWarningOutlineMedium)]),
      h('div', { class: css.cautionBody }, [
        h('p', { class: css.warning }, [message]),
        steps.length > 0 && h('ol', { class: `${css.warning} ${css.warningList}` }, steps.map(step => h('li', { key: step }, [step]))),
      ]),
    ])
  }
}, {
  name: 'ConnectionNotice',
  props: ['t', 'useRemoteConnection'],
})

const QrLoginCard = defineComponent((props: Pick<RemoteConnectionSectionProps, 't' | 'useRemoteConnection' | 'create' | 'cancel' | 'reload'>) => {
  const stateRef = asRef(props.useRemoteConnection(state => state))
  return () => {
    const { deployment, phase, ticket, error, remainingSeconds, retainDetails } = stateRef.value
    const busy = phase === 'loading' || phase === 'creating' || phase === 'cancelling'
    const http = deployment?.url.startsWith('http:') === true
    const visibleTicket = phase === 'pending' && ticket !== null ? ticket : null
    const showQrPreview = visibleTicket !== null || busy
    const showDetails = visibleTicket !== null || retainDetails
    const regenerate = ticket !== null || retainDetails || phase === 'used' || phase === 'expired' || phase === 'replaced'
    const showQrBody = phase !== 'ready' && phase !== 'cancelled'
    return h('section', { class: css.card, 'aria-label': props.t('qrTitle'), 'aria-busy': busy || undefined }, [
      h('header', { class: css.cardHeader }, [
        h('h3', { class: css.methodTitle }, [props.t('qrTitle')]),
        h('div', { class: css.cardActions }, [
          h(Button, { variant: 'primary', size: 'sm', disabled: busy, onClick: props.create }, {
            default: () => [props.t(regenerate ? 'regenerate' : 'generate')],
          }),
          (ticket !== null || phase === 'creating') && h(Button, {
            variant: 'outline', size: 'sm', disabled: busy, onClick: props.cancel,
          }, { default: () => [props.t('cancel')] }),
        ]),
      ]),
      showQrBody && h('div', { class: css.cardBody }, [
        showQrPreview && h('div', { class: css.symbol }, [
          visibleTicket !== null && h(QRCodeSVG, {
            className: css.qr,
            value: visibleTicket.url,
            size: 240,
            marginSize: 4,
            level: 'M',
            role: 'img',
            'aria-label': props.t('qr'),
            title: props.t('qr'),
          }),
          busy && h('div', { class: css.progress, role: 'status', 'aria-label': props.t(phase) }, [
            h(StateDot, { state: 'ongoing', size: 20 }),
          ]),
        ]),
        h('div', { class: css.field }, [
          showQrPreview && h('div', {
            class: showDetails ? css.field : `${css.field} ${css.placeholder}`,
            'aria-hidden': !showDetails || undefined,
          }, [
            h('p', { class: css.qrDetails }, [
              h('span', { class: css.countdown, role: 'timer', 'aria-live': 'off' }, [
                props.t('expires', { seconds: String(remainingSeconds) }),
              ]),
            ]),
            CredentialWarning({ t: props.t, http, method: 'qr' }),
          ]),
          phase === 'expired' && h('div', { class: css.caution, role: 'status' }, [
            h('span', { class: css.cautionIcon, 'aria-hidden': 'true' }, [h(IconWarningOutlineMedium)]),
            h('div', { class: css.cautionBody }, [h('p', { class: css.warning }, [props.t('expired')])]),
          ]),
          (phase === 'used' || phase === 'replaced') && h('p', { class: css.notice, role: 'status' }, [props.t(phase)]),
          error !== null && h('p', { class: css.error, role: 'alert' }, [props.t(error)]),
          (error === 'loadFailed' || error === 'statusFailed') && h('div', { class: css.actions }, [
            h(Button, { variant: 'outline', size: 'sm', onClick: props.reload }, { default: () => [props.t('retry')] }),
          ]),
        ]),
      ]),
    ])
  }
}, {
  name: 'QrLoginCard',
  props: ['t', 'useRemoteConnection', 'create', 'cancel', 'reload'],
})

const AccessAddressCard = defineComponent((props: Pick<RemoteConnectionSectionProps, 't' | 'useRemoteConnection' | 'useLoginLink' | 'copyLink' | 'reload'>) => {
  const deploymentRef = asRef(props.useRemoteConnection(state => state.deployment))
  const errorRef = asRef(props.useRemoteConnection(state => state.error))
  const linkRef = asRef(props.useLoginLink(state => state))
  return () => {
    const deployment = deploymentRef.value
    const error = errorRef.value
    const link = linkRef.value
    const confirmed = deployment !== null && link.phase !== 'unverified' && link.phase !== 'loading'
    const credentialUrl = confirmed && deployment.loginUrlAllowed ? link.url : null
    const http = deployment?.url.startsWith('http:') === true
    return h('section', { class: css.card, 'aria-label': props.t('addressTitle') }, [
      h('header', { class: css.header }, [
        h('h3', { class: css.methodTitle }, [props.t('addressTitle')]),
      ]),
      deployment?.availability !== 'available' && error !== null && [
        h('p', { class: css.error, role: 'alert' }, [props.t(error)]),
        h('div', { class: css.actions }, [
          h(Button, { variant: 'outline', size: 'sm', onClick: props.reload }, { default: () => [props.t('retry')] }),
        ]),
      ],
      h('div', { class: css.linkRow }, [
        h('div', { class: css.linkPreview }, [
          h('code', { class: css.linkUrl }, [confirmed ? credentialUrl ?? deployment.url : link.pageOrigin]),
        ]),
        h(Button, {
          variant: 'outline',
          size: 'sm',
          disabled: !confirmed || link.phase === 'copying',
          onClick: props.copyLink,
        }, { default: () => [props.t('copyLink')] }),
      ]),
      credentialUrl !== null && link.copied && CredentialWarning({ t: props.t, http, method: 'link' }),
    ])
  }
}, {
  name: 'AccessAddressCard',
  props: ['t', 'useRemoteConnection', 'useLoginLink', 'copyLink', 'reload'],
})

/**
 * Present address prerequisites, an access address, available QR login, and pairing cards.
 * @param props - Section injection and standard slot props.
 * @returns Remote connection settings content.
 */
export const RemoteConnectionSection: DefineComponent<RemoteConnectionSectionProps> = defineComponent((props: RemoteConnectionSectionProps) => {
  const pairingAvailableRef = asRef(props.useApproval(state => state.available))
  const availableRef = asRef(props.useRemoteConnection(state => state.deployment?.availability === 'available'))
  const loadingRef = asRef(props.useRemoteConnection(state => state.phase === 'loading' && state.deployment === null))
  return () => {
    const pairingAvailable = pairingAvailableRef.value
    const available = availableRef.value
    const loading = loadingRef.value
    if (loading) {
      return h('section', { class: css.section, 'aria-label': props.t('title') }, [
        h(AccessAddressCard, {
          t: props.t,
          useRemoteConnection: props.useRemoteConnection,
          useLoginLink: props.useLoginLink,
          copyLink: props.copyLink,
          reload: props.reload,
        }),
        pairingAvailable && h(PairingRequests, {
          useResource: props.useResource,
          useApproval: props.useApproval,
          decide: props.decide,
          dismiss: props.dismiss,
          t: props.t,
        }),
        h('div', { class: css.loading, role: 'status', 'aria-label': props.t('loading') }, [
          h(StateDot, { state: 'ongoing', size: 20 }),
        ]),
      ])
    }
    return h('section', { class: css.section, 'aria-label': props.t('title') }, [
      h('h2', { class: css.title }, [props.t('title')]),
      h(ConnectionNotice, { t: props.t, useRemoteConnection: props.useRemoteConnection }),
      h(AccessAddressCard, {
        t: props.t,
        useRemoteConnection: props.useRemoteConnection,
        useLoginLink: props.useLoginLink,
        copyLink: props.copyLink,
        reload: props.reload,
      }),
      available && h(QrLoginCard, {
        t: props.t,
        useRemoteConnection: props.useRemoteConnection,
        create: props.create,
        cancel: props.cancel,
        reload: props.reload,
      }),
      pairingAvailable && h(PairingRequests, {
        useResource: props.useResource,
        useApproval: props.useApproval,
        decide: props.decide,
        dismiss: props.dismiss,
        t: props.t,
      }),
    ])
  }
}, {
  name: 'RemoteConnectionSection',
  props: [
    't', 'close', 'useResource', 'useRemoteConnection', 'create', 'cancel', 'reload',
    'useLoginLink', 'copyLink', 'dismissCopyNotice', 'useApproval', 'decide', 'dismiss',
  ],
}) as unknown as DefineComponent<RemoteConnectionSectionProps>
