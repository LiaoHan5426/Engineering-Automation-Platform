/** The dialogs one stored bot opens from its row: Edit, Check setup, Replace secret and Remove. */
import { defineComponent, Fragment, h, ref } from 'vue'
import type { PropType } from 'vue'
import { IconUsersOutlineRegular, IconUserOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ImBotAccessView, ImBotId, ImBotUpdateRequest, ImBotView } from '../types.ts'
import type { BotsActions } from './actions.ts'
import { accessKind, type AccessKind, type Translate } from './copy.ts'
import { ChoiceCards, DialogFrame, PrimaryButton, SecondaryButton, TextField, type ChoiceCard } from './DialogParts.tsx'
import { DispatchFields, dispatchDraft, dispatchOf, dispatchProblem, type DispatchDraft, type WorkspaceChoice } from './DispatchFields.tsx'
import { Readiness, type ReadinessCheck } from './Readiness.tsx'
import css from './Dialog.module.css'

function accessOf(bot: ImBotView, kind: AccessKind): Pick<ImBotAccessView, 'users' | 'chats' | 'writable'> {
  switch (kind) {
    case 'owner': return { users: bot.owner === undefined ? [] : [bot.owner], chats: [], writable: true }
    case 'anyone': return { users: [], chats: [], writable: true }
    case 'limited': return { users: bot.access.users, chats: bot.access.chats, writable: true }
  }
}

const OwnerMark = defineComponent({
  name: 'OwnerMark',
  props: { avatar: { type: String, default: undefined } },
  setup(props) {
    const failed = ref(false)
    return () => {
      if (props.avatar === undefined || failed.value) return h(IconUserOutlineRegular, { size: 20 })
      return h('img', {
        src: props.avatar,
        class: css.ownerAvatar,
        alt: '',
        draggable: false,
        referrerpolicy: 'no-referrer',
        onError: () => { failed.value = true },
      })
    }
  },
})

function accessCards(bot: ImBotView, t: Translate): ChoiceCard<AccessKind>[] {
  const cards: ChoiceCard<AccessKind>[] = []
  if (bot.owner !== undefined) {
    cards.push({
      value: 'owner',
      title: t('accessChoiceOwner'),
      description: t('accessChoiceOwnerDescription'),
      icon: h(OwnerMark, { avatar: bot.ownerAvatar }),
    })
  }
  cards.push({
    value: 'anyone',
    title: t('accessChoiceAnyone'),
    description: t('accessChoiceAnyoneDescription'),
    icon: h(IconUsersOutlineRegular, { size: 20 }),
  })
  if (accessKind(bot) === 'limited') {
    cards.push({
      value: 'limited',
      title: t('accessChoiceKeep'),
      description: t('accessChoiceKeepDescription', { users: String(bot.access.users.length), chats: String(bot.access.chats.length) }),
    })
  }
  return cards
}

/**
 * Edit one bot's name, who may talk to it and its answering agent.
 */
export const EditBotDialog = defineComponent({
  name: 'EditBotDialog',
  props: {
    t: { type: Function as PropType<Translate>, required: true },
    bot: { type: Object as PropType<ImBotView>, required: true },
    onClose: { type: Function as PropType<() => void>, required: true },
    save: { type: Function as PropType<(id: ImBotId, patch: ImBotUpdateRequest) => Promise<boolean>>, required: true },
    loadChoices: { type: Function as PropType<BotsActions['dispatchChoices']>, required: true },
    workspaces: { type: Array as PropType<readonly WorkspaceChoice[]>, required: true },
  },
  setup(props) {
    const name = ref(props.bot.label)
    const access = ref<AccessKind>(accessKind(props.bot))
    const dispatch = ref<DispatchDraft>(dispatchDraft(props.bot.access.dispatch))
    const attempted = ref(false)
    const saving = ref(false)

    const closeUnlessSaving = (): void => { if (!saving.value) props.onClose() }
    const submit = async (): Promise<void> => {
      attempted.value = true
      if (dispatchProblem(dispatch.value) !== undefined) return
      saving.value = true
      const saved = await props.save(props.bot.id, {
        label: name.value.trim(),
        access: { ...accessOf(props.bot, access.value), dispatch: dispatchOf(dispatch.value) },
      })
      saving.value = false
      if (saved) props.onClose()
    }

    return () =>
      h(
        DialogFrame,
        { title: props.t('editTitle'), closeLabel: props.t('close'), onClose: closeUnlessSaving },
        {
          default: () => [
            h(TextField, { label: props.t('name'), value: name.value, onChange: val => { name.value = val }, autofocus: true }),
            h('section', { class: css.section, 'aria-label': props.t('access') }, [
              h('h3', { class: css.sectionTitle }, props.t('access')),
              ChoiceCards({
                label: props.t('access'),
                value: access.value,
                onChange: val => { access.value = val },
                cards: accessCards(props.bot, props.t),
              }),
            ]),
            h(DispatchFields, {
              t: props.t,
              draft: dispatch.value,
              onChange: val => { dispatch.value = val },
              loadChoices: props.loadChoices,
              workspaces: props.workspaces,
              showProblem: attempted.value,
            }),
          ],
          footer: () =>
            h(Fragment, null, [
              h(SecondaryButton, { disabled: saving.value, onClick: props.onClose }, { default: () => props.t('cancel') }),
              h(
                PrimaryButton,
                {
                  disabled: name.value.trim() === '',
                  busy: saving.value,
                  busyLabel: props.t('waiting'),
                  onClick: () => { void submit() },
                },
                { default: () => props.t('save') },
              ),
            ]),
        },
      )
  },
})

/**
 * Show whether one bot's application is set up.
 */
export function CheckBotDialog({ t, bot, onClose, check, onRetry }: {
  readonly t: Translate
  readonly bot: ImBotView
  readonly onClose: () => void
  readonly check: ReadinessCheck
  readonly onRetry: () => void
}) {
  return h(
    DialogFrame,
    { title: t('checkTitle', { name: bot.label }), closeLabel: t('close'), onClose },
    {
      default: () => Readiness({ check, t }),
      footer: () =>
        h(Fragment, null, [
          h(SecondaryButton, { disabled: check.kind === 'checking', onClick: onRetry }, { default: () => t('retry') }),
          h(PrimaryButton, { onClick: onClose }, { default: () => t('done') }),
        ]),
    },
  )
}

/**
 * Replace one bot's secret; a failed replacement keeps the dialog open.
 */
export const SecretDialog = defineComponent({
  name: 'SecretDialog',
  props: {
    t: { type: Function as PropType<Translate>, required: true },
    bot: { type: Object as PropType<ImBotView>, required: true },
    onClose: { type: Function as PropType<() => void>, required: true },
    replaceSecret: { type: Function as PropType<BotsActions['replaceSecret']>, required: true },
  },
  setup(props) {
    const secret = ref('')
    const saving = ref(false)
    const closeUnlessSaving = (): void => { if (!saving.value) props.onClose() }
    const submit = (): void => {
      saving.value = true
      void props.replaceSecret(props.bot.id, secret.value).then((saved) => {
        saving.value = false
        if (saved) props.onClose()
      })
    }

    return () =>
      h(
        DialogFrame,
        {
          title: props.t('secretTitle'),
          description: props.t('secretDescription'),
          closeLabel: props.t('close'),
          onClose: closeUnlessSaving,
        },
        {
          default: () =>
            h(TextField, {
              label: props.t('secretField'),
              value: secret.value,
              onChange: val => { secret.value = val },
              secret: true,
              autofocus: true,
            }),
          footer: () =>
            h(Fragment, null, [
              h(SecondaryButton, { disabled: saving.value, onClick: props.onClose }, { default: () => props.t('cancel') }),
              h(
                PrimaryButton,
                { disabled: secret.value === '', busy: saving.value, busyLabel: props.t('waiting'), onClick: submit },
                { default: () => props.t('save') },
              ),
            ]),
        },
      )
  },
})

/**
 * Confirm removing one bot.
 */
export function RemoveBotDialog({ t, bot, onClose, onConfirm }: {
  readonly t: Translate
  readonly bot: ImBotView
  readonly onClose: () => void
  readonly onConfirm: () => void
}) {
  const confirm = (): void => {
    onClose()
    onConfirm()
  }
  return h(
    DialogFrame,
    {
      title: t('removeTitle', { name: bot.label }),
      description: t('removeDescription'),
      closeLabel: t('close'),
      onClose,
    },
    {
      footer: () =>
        h(Fragment, null, [
          h(SecondaryButton, { onClick: onClose }, { default: () => t('cancel') }),
          h(PrimaryButton, { danger: true, onClick: confirm }, { default: () => t('remove') }),
        ]),
    },
  )
}
