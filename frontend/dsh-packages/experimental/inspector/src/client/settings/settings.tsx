/** Plugins-page configuration of the Inspector fields that the Host applies without restarting the Worker. */
import type { Context } from '@deepseek-ai/cordis'
import { defineComponent, h, useId } from 'vue'
import type { PropType } from 'vue'
import { SettingsForm, SettingsValueField, Switch } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SettingsFieldState } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer-vue/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { MAX_STALL_PROFILES } from '../../shared/stalls.ts'
import {
  InspectorSettingsForm,
  type InspectorNumberField, type InspectorSettings, type InspectorSettingsFace, type InspectorSwitchField,
} from './form.ts'
import { zh, en, ja, es, fr, de, ru, pt, formLabels } from './locales.ts'
import css from './settings.module.css'

const NS = 'inspectorSettings'
const ENTRY_ID = 'experimental-inspector'

type Locale = PropsLocale<typeof NS>

const SwitchRow = defineComponent({
  name: 'InspectorSwitchRow',
  props: {
    field: { type: String as PropType<InspectorSwitchField>, required: true },
    label: { type: String, required: true },
    hint: { type: String, required: true },
    checked: { type: Boolean, required: true },
    disabled: { type: Boolean, required: true },
    toggle: { type: Function as PropType<InspectorSettingsFace['toggle']>, required: true },
  },
  setup(props) {
    const hintId = useId()
    const change = (enabled: boolean): void => { props.toggle(props.field, enabled) }
    return () =>
      h('div', { class: css.switch }, [
        h('div', { class: css.head }, [
          h('span', { class: css.label }, props.label),
          h(Switch, { checked: props.checked, label: props.label, describedBy: hintId, disabled: props.disabled, onChange: change }),
        ]),
        h('p', { id: hintId, class: css.hint }, props.hint),
      ])
  },
})

const LimitField = defineComponent({
  name: 'InspectorLimitField',
  props: {
    t: { type: Function as PropType<Locale['t']>, required: true },
    field: { type: String as PropType<InspectorNumberField>, required: true },
    label: { type: String, required: true },
    hint: { type: String, required: true },
    invalidLabel: { type: String, required: true },
    state: { type: Object as PropType<SettingsFieldState>, required: true },
    disabled: { type: Boolean, required: true },
    edit: { type: Function as PropType<InspectorSettingsFace['edit']>, required: true },
    resetField: { type: Function as PropType<InspectorSettingsFace['resetField']>, required: true },
  },
  setup(props) {
    const id = useId()
    const onEdit = (text: string): void => { props.edit(props.field, text) }
    const onReset = (): void => { props.resetField(props.field) }
    return () =>
      h(SettingsValueField, {
        id,
        label: props.label,
        hint: props.hint,
        invalidLabel: props.invalidLabel,
        overriddenLabel: props.t('overridden'),
        resetLabel: props.t('reset'),
        numeric: true,
        disabled: props.disabled,
        ...props.state,
        onEdit,
        onReset,
      })
  },
})

type InspectorSettingsPageProps = PropsRuntime<'plugins.row.config'> & Locale & InjectFace<InspectorSettingsFace>

const InspectorSettingsPage = defineComponent({
  name: 'InspectorSettingsPage',
  props: {
    view: { type: String as PropType<InspectorSettingsPageProps['view']>, required: true },
    t: { type: Function as PropType<Locale['t']>, required: true },
    useInspectorSettings: { type: Function as PropType<InspectorSettingsPageProps['useInspectorSettings']>, required: true },
    toggle: { type: Function as PropType<InspectorSettingsPageProps['toggle']>, required: true },
    edit: { type: Function as PropType<InspectorSettingsPageProps['edit']>, required: true },
    resetField: { type: Function as PropType<InspectorSettingsPageProps['resetField']>, required: true },
    save: { type: Function as PropType<InspectorSettingsPageProps['save']>, required: true },
    discard: { type: Function as PropType<InspectorSettingsPageProps['discard']>, required: true },
  },
  setup(props) {
    const state = props.useInspectorSettings(snapshot => snapshot)
    const headingId = useId()

    return () => {
      if (props.view === 'summary') return props.t('summary')
      const current = state.value
      const disabled = !current.writable || current.saving
      const limit = { t: props.t, disabled, edit: props.edit, resetField: props.resetField }
      return h(
        SettingsForm,
        {
          labels: formLabels(props.t),
          state: current,
          onSave: props.save,
          onDiscard: props.discard,
        },
        {
          default: () => [
            h('section', { class: css.section, 'aria-labelledby': `${headingId}-network` }, [
              h('h3', { class: css.heading, id: `${headingId}-network` }, props.t('networkSection')),
              h('div', { class: css.rows }, [
                h(SwitchRow, {
                  field: 'captureFetch',
                  label: props.t('captureFetch'),
                  hint: props.t('captureFetchHint'),
                  checked: current.captureFetch,
                  disabled,
                  toggle: props.toggle,
                }),
              ]),
            ]),
            h('section', { class: css.section, 'aria-labelledby': `${headingId}-stalls` }, [
              h('h3', { class: css.heading, id: `${headingId}-stalls` }, props.t('stallSection')),
              h('div', { class: css.rows }, [
                h(SwitchRow, {
                  field: 'profileStalls',
                  label: props.t('profileStalls'),
                  hint: props.t('profileStallsHint'),
                  checked: current.profileStalls,
                  disabled,
                  toggle: props.toggle,
                }),
                h(LimitField, {
                  ...limit,
                  field: 'stallThresholdMs',
                  label: props.t('stallThreshold'),
                  hint: props.t('stallThresholdHint'),
                  invalidLabel: props.t(current.unordered ? 'invalidThresholdOrder' : 'invalidDuration'),
                  state: current.stallThresholdMs,
                }),
                h(LimitField, {
                  ...limit,
                  field: 'stallHeartbeatIntervalMs',
                  label: props.t('stallHeartbeat'),
                  hint: props.t('stallHeartbeatHint'),
                  invalidLabel: props.t(current.unordered ? 'invalidHeartbeatOrder' : 'invalidDuration'),
                  state: current.stallHeartbeatIntervalMs,
                }),
                h(LimitField, {
                  ...limit,
                  field: 'stallMaxCaptureMs',
                  label: props.t('stallMaxCapture'),
                  hint: props.t('stallMaxCaptureHint'),
                  invalidLabel: props.t('invalidDuration'),
                  state: current.stallMaxCaptureMs,
                }),
                h(LimitField, {
                  ...limit,
                  field: 'stallWindowMs',
                  label: props.t('stallWindow'),
                  hint: props.t('stallWindowHint'),
                  invalidLabel: props.t('invalidDuration'),
                  state: current.stallWindowMs,
                }),
                h(LimitField, {
                  ...limit,
                  field: 'maxStallProfiles',
                  label: props.t('maxStallProfiles'),
                  hint: props.t('maxStallProfilesHint', { max: MAX_STALL_PROFILES }),
                  invalidLabel: props.t('invalidMaxProfiles', { max: MAX_STALL_PROFILES }),
                  state: current.maxStallProfiles,
                }),
                h(SwitchRow, {
                  field: 'traceSkill',
                  label: props.t('traceSkill'),
                  hint: props.t('traceSkillHint'),
                  checked: current.traceSkill,
                  disabled,
                  toggle: props.toggle,
                }),
              ]),
            ]),
          ],
        },
      )
    }
  },
})

/**
 * Register the configuration page of the Inspector row on the Plugins page while the Host serves the entry's form.
 */
export function registerInspectorSettings(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }))
  const form = new InspectorSettingsForm(ctx.configForms.get<InspectorSettings>(ENTRY_ID))
  ctx.effect(() => () => { form.dispose() })
  ctx.effect(() => ctx.configForms.whileServed([ENTRY_ID], () => ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
    name: 'plugins.row.config', key: '@deepseek-ai/dsh-experimental-inspector-profile#experimental-inspector', locale: NS,
    inject: () => form.inject(),
  }, InspectorSettingsPage))))
}
