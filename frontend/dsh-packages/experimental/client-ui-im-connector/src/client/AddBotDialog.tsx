/**
 * The Add bot dialog: choose a platform, name the bot and its answering agent, connect via QR or credentials.
 */
import { defineComponent, Fragment, h, onBeforeUnmount, ref, useId } from 'vue'
import type { PropType } from 'vue'
import {
  Button, Checkbox, IconCopyOutlineRegular, IconLoadingOutlineRegular, IconRightUpOutlineRegular,
  IconWarningOutlineRegular, SegmentedControl, StateDot, Tag, useClipboardCopy,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ImBotOptions, ImBotView } from '../types.ts'
import type { BotsActions, ProvisionNotice } from './actions.ts'
import { botPlatformName, platformName, provisionReason, scanInstruction, type Translate } from './copy.ts'
import { ChoiceCards, DialogFrame, Failure, PrimaryButton, SecondaryButton, TextField } from './DialogParts.tsx'
import { DispatchFields, dispatchDraft, dispatchOf, dispatchProblem, type DispatchDraft, type WorkspaceChoice } from './DispatchFields.tsx'
import type { ProvisionRun } from './model.ts'
import { PlatformMark } from './PlatformIcon.tsx'
import { QrCode } from './QrCode.tsx'
import { Readiness, useReadinessCheck } from './Readiness.tsx'
import css from './Dialog.module.css'

type Step = 'platform' | 'basics' | 'scan' | 'credentials' | 'done'
type Method = 'scan' | 'credentials'
type LarkProduct = 'feishu' | 'lark'

/** Props of {@link AddBotDialog}. */
export interface AddBotDialogProps {
  readonly t: Translate
  readonly actions: Pick<BotsActions, 'create' | 'provision' | 'check' | 'dispatchChoices'>
  readonly platforms: readonly string[]
  readonly workspaces: readonly WorkspaceChoice[]
  readonly onClose: () => void
}

function botOptions(platform: string, product: LarkProduct): ImBotOptions {
  return platform === 'lark' ? { platform: product } : {}
}

const ScanBody = defineComponent({
  name: 'ScanBody',
  props: {
    t: { type: Function as PropType<Translate>, required: true },
    platform: { type: String, required: true },
    notice: { type: Object as PropType<ProvisionNotice | undefined>, default: undefined },
    error: { type: null as unknown as PropType<unknown>, default: undefined },
  },
  setup(props) {
    const { copied, copy } = useClipboardCopy()

    return () => {
      const url = props.notice?.url
      if (props.error !== undefined) {
        return h('div', { class: css.scan }, [
          h('div', { class: css.qrFrame }, [h(IconWarningOutlineRegular, { size: 28, className: css.scanWarning })]),
          Failure({ error: props.error, t: props.t }),
        ])
      }
      if (url === undefined) {
        return h('div', { class: css.scan }, [
          h('div', { class: css.qrFrame }, [h(StateDot, { state: 'ongoing', size: 20 })]),
          h('p', { class: css.waitLine, role: 'status' }, props.t('requesting')),
        ])
      }
      return h('div', { class: css.scan }, [
        h('div', { class: css.qrFrame }, [h(QrCode, { value: url, label: props.t('qrCode') })]),
        props.notice?.code === undefined ? null : h('p', { class: css.code }, props.t('userCode', { code: props.notice.code })),
        h('p', { class: css.instruction }, scanInstruction(props.platform, props.t)),
        h('div', { class: css.linkActions }, [
          h(
            Button,
            {
              variant: 'outline',
              size: 'sm',
              className: css.linkAction,
              icon: h(IconRightUpOutlineRegular, { size: 14 }),
              onClick: () => { window.open(url, '_blank', 'noopener,noreferrer') },
            },
            { default: () => props.t('openLink') },
          ),
          h(
            Button,
            {
              variant: 'outline',
              size: 'sm',
              className: css.linkAction,
              icon: h(IconCopyOutlineRegular, { size: 14 }),
              onClick: () => { void copy(url) },
            },
            { default: () => props.t(copied.value ? 'copied' : 'copyLink') },
          ),
        ]),
        h('p', { class: css.waitLine, role: 'status' }, [
          h(IconLoadingOutlineRegular, { size: 14, className: css.spinner }),
          props.t('waitingConfirm'),
        ]),
      ])
    }
  },
})

/**
 * Walk the user through adding one bot.
 */
export const AddBotDialog = defineComponent({
  name: 'AddBotDialog',
  props: {
    t: { type: Function as PropType<Translate>, required: true },
    actions: { type: Object as PropType<AddBotDialogProps['actions']>, required: true },
    platforms: { type: Array as PropType<readonly string[]>, required: true },
    workspaces: { type: Array as PropType<readonly WorkspaceChoice[]>, required: true },
    onClose: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    const productId = useId()
    const step = ref<Step>('platform')
    const platform = ref(props.platforms[0] ?? '')
    const name = ref('')
    const product = ref<LarkProduct>('feishu')
    const method = ref<Method>('scan')
    const admitOwner = ref(true)
    const dispatch = ref<DispatchDraft>(dispatchDraft(undefined))
    const attempted = ref(false)
    const appId = ref('')
    const secret = ref('')
    const notice = ref<ProvisionNotice | undefined>()
    const scanError = ref<unknown>()
    const creating = ref(false)
    const createError = ref<unknown>()
    const created = ref<ImBotView | undefined>()
    const [check, startCheck] = useReadinessCheck(props.actions.check)
    let run: ProvisionRun | undefined

    const stopScan = (): void => {
      const current = run
      run = undefined
      current?.cancel()
    }
    onBeforeUnmount(stopScan)

    const finish = (bot: ImBotView): void => {
      created.value = bot
      step.value = 'done'
      startCheck(bot.id)
    }

    const startScan = (): void => {
      stopScan()
      notice.value = undefined
      scanError.value = undefined
      step.value = 'scan'
      const started = props.actions.provision({
        platform: platform.value,
        label: name.value.trim(),
        options: botOptions(platform.value, product.value),
        admitOwner: admitOwner.value,
        access: { users: [], chats: [], writable: true, dispatch: dispatchOf(dispatch.value) },
      }, (next) => { if (run === started) notice.value = next })
      run = started
      started.done.then((bot) => {
        if (run !== started) return
        run = undefined
        finish(bot)
      }, (error: unknown) => {
        if (run !== started) return
        run = undefined
        scanError.value = error
      })
    }

    const submitCredentials = async (): Promise<void> => {
      creating.value = true
      createError.value = undefined
      try {
        finish(await props.actions.create({
          platform: platform.value,
          label: name.value.trim(),
          appId: appId.value.trim(),
          secret: secret.value,
          options: botOptions(platform.value, product.value),
          access: { users: [], chats: [], writable: true, dispatch: dispatchOf(dispatch.value) },
        }))
      } catch (error) {
        createError.value = error
      } finally {
        creating.value = false
      }
    }

    const close = (): void => {
      stopScan()
      props.onClose()
    }
    const continueBasics = (): void => {
      attempted.value = true
      if (dispatchProblem(dispatch.value) !== undefined) return
      if (method.value === 'scan') startScan()
      else step.value = 'credentials'
    }
    const leaveScan = (): void => {
      stopScan()
      step.value = 'basics'
    }

    return () => {
      const platformLabel = platformName(platform.value, props.t)
      switch (step.value) {
        case 'platform':
          return h(
            DialogFrame,
            {
              title: props.t('addTitle'),
              description: props.t('addDescription'),
              closeLabel: props.t('close'),
              onClose: close,
            },
            {
              default: () =>
                ChoiceCards({
                  label: props.t('platform'),
                  value: platform.value,
                  onChange: val => { platform.value = val },
                  autofocus: true,
                  cards: props.platforms.map(id => ({
                    value: id,
                    title: platformName(id, props.t),
                    icon: PlatformMark({ platform: id, size: 24 }),
                  })),
                }),
              footer: () =>
                h(Fragment, null, [
                  h(SecondaryButton, { onClick: close }, { default: () => props.t('cancel') }),
                  h(PrimaryButton, { disabled: platform.value === '', onClick: () => { step.value = 'basics' } }, { default: () => props.t('next') }),
                ]),
            },
          )
        case 'basics':
          return h(
            DialogFrame,
            {
              title: props.t('basicsTitle', { platform: platformLabel }),
              description: props.t('basicsDescription'),
              closeLabel: props.t('close'),
              onClose: close,
            },
            {
              default: () => [
                h(TextField, {
                  label: props.t('name'),
                  value: name.value,
                  onChange: val => { name.value = val },
                  placeholder: props.t('namePlaceholder'),
                  autofocus: true,
                }),
                platform.value === 'lark'
                  ? h('div', { class: css.field }, [
                    h('span', { class: css.label }, props.t('product')),
                    h(SegmentedControl<LarkProduct>, {
                      id: productId,
                      label: props.t('product'),
                      value: product.value,
                      onChange: val => { product.value = val },
                      options: [
                        { value: 'feishu', label: props.t('productFeishu') },
                        { value: 'lark', label: props.t('productLark') },
                      ],
                    }),
                  ])
                  : null,
                h(DispatchFields, {
                  t: props.t,
                  draft: dispatch.value,
                  onChange: val => { dispatch.value = val },
                  loadChoices: props.actions.dispatchChoices,
                  workspaces: props.workspaces,
                  showProblem: attempted.value,
                }),
                h('section', { class: css.section, 'aria-label': props.t('method') }, [
                  h('h3', { class: css.sectionTitle }, props.t('method')),
                  ChoiceCards({
                    label: props.t('method'),
                    value: method.value,
                    onChange: val => { method.value = val },
                    cards: [
                      { value: 'scan', title: props.t('methodScan'), description: props.t('methodScanDescription') },
                      { value: 'credentials', title: props.t('methodCredentials'), description: props.t('methodCredentialsDescription') },
                    ],
                  }),
                  method.value === 'scan'
                    ? h(Checkbox, {
                      label: props.t('admitOwner'),
                      checked: admitOwner.value,
                      onChange: val => { admitOwner.value = val },
                    })
                    : null,
                ]),
              ],
              footer: () =>
                h(Fragment, null, [
                  h(SecondaryButton, { onClick: () => { step.value = 'platform' } }, { default: () => props.t('back') }),
                  h(PrimaryButton, { disabled: name.value.trim() === '', onClick: continueBasics }, {
                    default: () => props.t(method.value === 'scan' ? 'showQr' : 'next'),
                  }),
                ]),
            },
          )
        case 'scan': {
          const expired = provisionReason(scanError.value) === 'expired'
          return h(
            DialogFrame,
            { title: props.t('scanTitle'), closeLabel: props.t('close'), onClose: close },
            {
              default: () => h(ScanBody, { t: props.t, platform: platform.value, notice: notice.value, error: scanError.value }),
              footer: () =>
                h(Fragment, null, [
                  h(SecondaryButton, { onClick: leaveScan }, { default: () => props.t('back') }),
                  h(PrimaryButton, { busy: scanError.value === undefined, busyLabel: props.t('waiting'), onClick: startScan }, {
                    default: () => props.t(expired ? 'newCode' : 'retry'),
                  }),
                ]),
            },
          )
        }
        case 'credentials':
          return h(
            DialogFrame,
            {
              title: props.t('credentialsTitle'),
              description: props.t('credentialsDescription', { platform: platformLabel }),
              closeLabel: props.t('close'),
              onClose: close,
            },
            {
              default: () => [
                h(TextField, {
                  label: props.t('appIdField'),
                  value: appId.value,
                  onChange: val => { appId.value = val },
                  disabled: creating.value,
                  autofocus: true,
                }),
                h(TextField, {
                  label: props.t('secretField'),
                  value: secret.value,
                  onChange: val => { secret.value = val },
                  disabled: creating.value,
                  secret: true,
                }),
                h('p', { class: css.hint }, props.t('accessChoiceAnyoneDescription')),
                createError.value === undefined ? null : Failure({ error: createError.value, t: props.t }),
              ],
              footer: () =>
                h(Fragment, null, [
                  h(SecondaryButton, { disabled: creating.value, onClick: () => { step.value = 'basics' } }, { default: () => props.t('back') }),
                  h(
                    PrimaryButton,
                    {
                      disabled: appId.value.trim() === '' || secret.value === '',
                      busy: creating.value,
                      busyLabel: props.t('waiting'),
                      onClick: () => { void submitCredentials() },
                    },
                    { default: () => props.t('addBot') },
                  ),
                ]),
            },
          )
        case 'done': {
          if (created.value === undefined || check.value === undefined) return null
          return h(
            DialogFrame,
            {
              title: props.t('doneTitle'),
              description: props.t('doneDescription', { name: created.value.label }),
              closeLabel: props.t('close'),
              onClose: props.onClose,
            },
            {
              default: () => [
                h('div', { class: css.botCard }, [
                  h('span', { class: css.botTitle }, [
                    created.value!.label,
                    h(Tag, { tone: 'neutral', className: css.platformTag }, { default: () => botPlatformName(created.value!, props.t) }),
                  ]),
                  h('span', { class: css.botMeta }, props.t('appIdValue', { appId: created.value!.appId })),
                ]),
                Readiness({ check: check.value, t: props.t }),
              ],
              footer: () => h(PrimaryButton, { onClick: props.onClose }, { default: () => props.t('done') }),
            },
          )
        }
      }
    }
  },
})
