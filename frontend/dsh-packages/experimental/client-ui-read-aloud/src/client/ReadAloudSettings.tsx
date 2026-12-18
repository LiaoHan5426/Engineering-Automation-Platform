/**
 * Bundle details: the voice preference with its audition, availability status, billing and guide link.
 */
import { defineComponent, h, onBeforeUnmount, ref, useId } from 'vue'
import type { PropType } from 'vue'
import { Button, IconWarningOutlineRegular, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type { HostObservable, InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ReadAloudStatus } from '@deepseek-ai/dsh-read-aloud/types'
import type { NS, ReadAloudKey } from './locales.ts'
import { ReadControl } from './ReadControl.tsx'
import type { ReaderState, ReadingNotice, SampleTarget } from './reader.ts'
import css from './ReadAloud.module.css'

/** Entry-injected availability, audition state, and the verbs of the section. */
export interface ReadAloudSettingsInjected {
  hooks: {
    readAloudStatus: HostObservable<ReadAloudStatus>
    reader: HostObservable<ReaderState>
    accountSignIn: HostObservable<boolean>
  }
  signIn: () => void
  configure: (voice: string) => Promise<void>
  toggleSample: (sample: SampleTarget) => void
  stopSample: () => void
  dismissSampleNotice: (seq: number) => void
}

/** Props of the bundle details section. */
export type ReadAloudSettingsProps = InjectFace<ReadAloudSettingsInjected> & PropsLocale<typeof NS>

/** Display names of the voices this Client knows; another id is shown as written. */
const VOICE_NAMES: ReadonlyMap<string, ReadAloudKey> = new Map<string, ReadAloudKey>([['stella', 'voice.stella'], ['tide', 'voice.tide']])
/** Audition failures that a sign-in, another API key, or a restored balance resolves; any other is a service failure. */
const CREDENTIAL: ReadonlySet<ReadingNotice> = new Set<ReadingNotice>(['sign-in-required', 'api-key-invalid', 'quota-exceeded'])
/** A failure names what to check, so it stays longer than the default three seconds. */
const HOLD_MS = 6000

/**
 * Render the read-aloud section of the bundle's details.
 */
export const ReadAloudSettings = defineComponent({
  name: 'ReadAloudSettings',
  props: {
    useReadAloudStatus: { type: Function as PropType<ReadAloudSettingsProps['useReadAloudStatus']>, required: true },
    useReader: { type: Function as PropType<ReadAloudSettingsProps['useReader']>, required: true },
    useAccountSignIn: { type: Function as PropType<ReadAloudSettingsProps['useAccountSignIn']>, required: true },
    signIn: { type: Function as PropType<ReadAloudSettingsProps['signIn']>, required: true },
    configure: { type: Function as PropType<ReadAloudSettingsProps['configure']>, required: true },
    toggleSample: { type: Function as PropType<ReadAloudSettingsProps['toggleSample']>, required: true },
    stopSample: { type: Function as PropType<ReadAloudSettingsProps['stopSample']>, required: true },
    dismissSampleNotice: { type: Function as PropType<ReadAloudSettingsProps['dismissSampleNotice']>, required: true },
    t: { type: Function as PropType<ReadAloudSettingsProps['t']>, required: true },
  },
  setup(props) {
    const state = props.useReadAloudStatus(status => status.state)
    const synthesis = props.useReadAloudStatus(status => status.synthesis)
    const phase = props.useReader(reader => reader.sample?.phase)
    const notice = props.useReader(reader => reader.sampleNotice)
    const canSignIn = props.useAccountSignIn(present => present)
    const saving = ref(false)
    const unsaved = ref(false)
    const field = useId()

    onBeforeUnmount(() => {
      props.stopSample()
    })

    const choose = async (voice: string): Promise<void> => {
      saving.value = true
      unsaved.value = false
      try {
        await props.configure(voice)
      } catch {
        unsaved.value = true
      } finally {
        saving.value = false
      }
    }

    const audition = (): void => {
      if (synthesis.value === undefined) return
      props.toggleSample({
        voice: synthesis.value.voice,
        language: props.t('settings.sampleLanguage'),
        sampleRate: synthesis.value.sampleRate,
      })
    }

    return () => {
      const currentSynthesis = synthesis.value
      const currentNotice = notice.value
      return h('div', { class: css.settings }, [
        state.value === 'sign-in-required'
          ? h('p', { class: css.status, role: 'status' }, [
            h('span', null, props.t('settings.signInRequired')),
            canSignIn.value
              ? h(Button, { size: 'sm', onClick: props.signIn }, { default: () => props.t('settings.signIn') })
              : null,
          ])
          : null,
        state.value === 'unavailable'
          ? h('p', { class: css.status, role: 'status' }, props.t('settings.unavailable'))
          : null,
        currentSynthesis !== undefined
          ? h('div', { class: css.voice }, [
            h('label', { for: field }, props.t('settings.voice')),
            h(
              'select',
              {
                id: field,
                value: currentSynthesis.voice,
                disabled: saving.value,
                onChange: (event: Event) => { void choose((event.target as HTMLSelectElement).value) },
              },
              currentSynthesis.voices.map((voice) => {
                const name = VOICE_NAMES.get(voice)
                return h('option', { key: voice, value: voice }, name === undefined ? voice : props.t(name))
              }),
            ),
            h(ReadControl, {
              phase: phase.value,
              idleLabel: props.t('settings.sample'),
              busyLabel: props.t('settings.sampleStop'),
              disabled: state.value !== 'ready',
              onToggle: audition,
            }),
            unsaved.value ? h('p', { class: css.voiceError, role: 'alert' }, props.t('settings.voiceFailed')) : null,
          ])
          : null,
        h('p', { class: css.billing }, [
          h('span', null, props.t('settings.billing')),
          h('span', null, props.t('settings.languages')),
          h(
            'a',
            { class: css.link, href: props.t('settings.guideUrl'), target: '_blank', rel: 'noopener noreferrer' },
            props.t('settings.guide'),
          ),
        ]),
        currentNotice !== null
          ? h(Toast, {
            key: currentNotice.seq,
            text: props.t(CREDENTIAL.has(currentNotice.kind) ? 'sample.credential' : 'sample.unavailable'),
            icon: h(IconWarningOutlineRegular),
            holdMs: HOLD_MS,
            onDone: () => { props.dismissSampleNotice(currentNotice.seq) },
          })
          : null,
      ])
    }
  },
})
