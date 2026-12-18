/** The IM bots page: the bot list with its states, switches and row actions, and the Add bot dialog. */
import { computed, defineComponent, h, onBeforeUnmount, onMounted, ref } from 'vue'
import type { PropType, VNodeChild } from 'vue'
import {
  Button, IconChecklistOutlineRegular, IconEditOutlineRegular, IconEllipsisOutlineRegular, IconPaperPlaneOutlineRegular,
  IconPlusOutlineRegular, IconShieldOutlineRegular, IconTrashOutlineRegular, Menu, MenuItemButton, StateDot, Switch, Tag, Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout-vue/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace-vue/client'
import type { ImBotId, ImBotView } from '../types.ts'
import type { BotsPageInjected } from './actions.ts'
import { AddBotDialog } from './AddBotDialog.tsx'
import { CheckBotDialog, EditBotDialog, RemoveBotDialog, SecretDialog } from './BotDialogs.tsx'
import { accessText, agentText, botPlatformName, stateText, type Translate } from './copy.ts'
import type { WorkspaceChoice } from './DispatchFields.tsx'
import type { NS } from './locales.ts'
import { BotAvatar } from './PlatformIcon.tsx'
import { useReadinessCheck } from './Readiness.tsx'
import css from './BotsPage.module.css'

/** Props the `main` slot renders the page with. */
export type BotsPageProps = PropsRuntime<'main'> & PropsLocale<typeof NS> & InjectFace<BotsPageInjected>

type RowAction = 'edit' | 'check' | 'secret' | 'remove'

type Dialog =
  | { readonly kind: 'add' }
  | { readonly kind: RowAction; readonly id: ImBotId }

interface RowActionItem {
  readonly action: RowAction
  readonly labelKey: 'edit' | 'check' | 'replaceSecret' | 'remove'
  readonly icon: () => VNodeChild
}

const ROW_ACTIONS: readonly RowActionItem[] = [
  { action: 'edit', labelKey: 'edit', icon: () => h(IconEditOutlineRegular, { size: 14 }) },
  { action: 'check', labelKey: 'check', icon: () => h(IconChecklistOutlineRegular, { size: 14 }) },
  { action: 'secret', labelKey: 'replaceSecret', icon: () => h(IconShieldOutlineRegular, { size: 14 }) },
  { action: 'remove', labelKey: 'remove', icon: () => h(IconTrashOutlineRegular, { size: 14 }) },
]

const BotRow = defineComponent({
  name: 'ImBotRow',
  props: {
    t: { type: Function as PropType<Translate>, required: true },
    bot: { type: Object as PropType<ImBotView>, required: true },
    onAction: { type: Function as PropType<(action: RowAction, id: ImBotId) => void>, required: true },
    setEnabled: { type: Function as PropType<(id: ImBotId, enabled: boolean) => Promise<void>>, required: true },
  },
  setup(props) {
    const menu = ref(false)
    const pending = ref<boolean | undefined>()

    const toggleEnabled = (enabled: boolean): void => {
      pending.value = enabled
      void props.setEnabled(props.bot.id, enabled).finally(() => { pending.value = undefined })
    }
    const closeMenu = (): void => { menu.value = false }
    const toggleMenu = (): void => { menu.value = !menu.value }
    const selectAction = (action: RowAction): void => {
      menu.value = false
      props.onAction(action, props.bot.id)
    }

    return () => {
      const state = stateText(props.bot.state, props.t)
      return h('li', { class: css.card, 'data-bot-id': props.bot.id }, [
        h('div', { class: css.cardHead }, [
          h('span', { class: css.cardIcon, 'aria-hidden': 'true' }, [
            h(BotAvatar, {
              platform: props.bot.platform,
              avatar: props.bot.state.kind === 'running' ? props.bot.state.avatar : undefined,
              size: 28,
              className: css.avatar,
            }),
          ]),
          h('div', { class: css.cardMain }, [
            h('div', { class: css.titleRow }, [
              h(
                'button',
                {
                  type: 'button',
                  class: css.cardOpen,
                  'aria-label': props.t('openEdit', { name: props.bot.label }),
                  onClick: () => { props.onAction('edit', props.bot.id) },
                },
                props.bot.label,
              ),
              h(Tag, { tone: 'neutral', className: css.statusTag }, { default: () => botPlatformName(props.bot, props.t) }),
            ]),
            h('span', { class: css.cardDesc }, [
              h('span', { class: css.state }, [h(StateDot, { state: state.dot }), state.label]),
              h('span', { class: css.metadata }, accessText(props.bot, props.t)),
              h('span', { class: css.metadata }, agentText(props.bot, props.t)),
            ]),
            props.bot.state.kind === 'failed'
              ? h('p', { class: css.reason }, props.t('failedReason', { error: props.bot.state.error }))
              : null,
          ]),
          h('div', { class: css.cardEnd }, [
            h(Switch, {
              label: props.t('enableBot', { name: props.bot.label }),
              checked: pending.value ?? props.bot.enabled,
              disabled: pending.value !== undefined,
              onChange: toggleEnabled,
            }),
            h(
              Menu,
              {
                open: menu.value,
                onClose: closeMenu,
                align: 'end',
                portal: true,
                autoFocus: true,
                anchor: h(
                  Tooltip,
                  { label: props.t('moreActions'), side: 'bottom', portal: true, disabled: menu.value },
                  {
                    default: () =>
                      h(
                        Button,
                        {
                          className: css.moreButton,
                          'aria-label': props.t('moreActionsFor', { name: props.bot.label }),
                          'aria-haspopup': 'menu',
                          'aria-expanded': menu.value,
                          onClick: toggleMenu,
                        },
                        { default: () => h(IconEllipsisOutlineRegular, { size: 16 }) },
                      ),
                  },
                ),
              },
              {
                default: () =>
                  ROW_ACTIONS.map(item =>
                    h(
                      MenuItemButton,
                      {
                        key: item.action,
                        icon: item.icon(),
                        danger: item.action === 'remove',
                        separatorBefore: item.action === 'remove',
                        onSelect: () => { selectAction(item.action) },
                      },
                      { default: () => props.t(item.labelKey) },
                    ),
                  ),
              },
            ),
          ]),
        ]),
      ])
    }
  },
})

function ListSkeleton({ label }: { readonly label: string }) {
  return h(
    'ul',
    { class: css.cards, role: 'status', 'aria-label': label },
    [0, 1, 2].map(index =>
      h('li', { key: index, class: css.card, 'aria-hidden': 'true' }, [
        h('div', { class: css.cardHead }, [
          h('span', { class: `${css.cardIcon} ${css.skeletonFill} ${css.skeletonIcon}` }),
          h('div', { class: css.cardMain }, [
            h('span', { class: `${css.skeletonText} ${css.skeletonTitle}` }, [h('span', { class: `${css.skeletonFill} ${css.skeletonBar}` })]),
            h('span', { class: `${css.skeletonText} ${css.skeletonDescription}` }, [h('span', { class: `${css.skeletonFill} ${css.skeletonBar}` })]),
          ]),
          h('div', { class: css.skeletonActions }),
        ]),
      ]),
    ),
  )
}

/**
 * List the stored bots and add, edit, check, re-key and remove them.
 */
export const BotsPage = defineComponent({
  name: 'BotsPage',
  props: {
    t: { type: Function as PropType<BotsPageProps['t']>, required: true },
    useImBots: { type: Function as PropType<BotsPageProps['useImBots']>, required: true },
    useWorkspaces: { type: Function as PropType<BotsPageProps['useWorkspaces']>, required: true },
    watch: { type: Function as PropType<BotsPageProps['watch']>, required: true },
    refresh: { type: Function as PropType<BotsPageProps['refresh']>, required: true },
    setEnabled: { type: Function as PropType<BotsPageProps['setEnabled']>, required: true },
    save: { type: Function as PropType<BotsPageProps['save']>, required: true },
    replaceSecret: { type: Function as PropType<BotsPageProps['replaceSecret']>, required: true },
    remove: { type: Function as PropType<BotsPageProps['remove']>, required: true },
    create: { type: Function as PropType<BotsPageProps['create']>, required: true },
    provision: { type: Function as PropType<BotsPageProps['provision']>, required: true },
    check: { type: Function as PropType<BotsPageProps['check']>, required: true },
    dispatchChoices: { type: Function as PropType<BotsPageProps['dispatchChoices']>, required: true },
  },
  setup(props) {
    const imBotsState = props.useImBots(value => value)
    const workspaceItems = props.useWorkspaces(value => value.items)
    const workspaces = computed<WorkspaceChoice[]>(() =>
      workspaceItems.value.map(workspace => ({ path: workspace.path, title: workspace.title })),
    )
    const dialog = ref<Dialog | undefined>()
    const [readiness, startCheck] = useReadinessCheck(props.check)

    let stopWatch: (() => void) | undefined
    onMounted(() => { stopWatch = props.watch() })
    onBeforeUnmount(() => { stopWatch?.() })

    const close = (): void => { dialog.value = undefined }
    const addBot = (): void => { dialog.value = { kind: 'add' } }
    const retryLoad = (): void => { void props.refresh() }
    const openRowDialog = (action: RowAction, id: ImBotId): void => {
      if (action === 'check') startCheck(id)
      dialog.value = { kind: action, id }
    }

    return () => {
      const { phase, snapshot } = imBotsState.value
      const platforms = snapshot?.platforms ?? []
      const bots = snapshot?.bots ?? []
      const currentDialog = dialog.value
      const target = currentDialog === undefined || currentDialog.kind === 'add'
        ? undefined
        : bots.find(bot => bot.id === currentDialog.id)
      const canAdd = platforms.length > 0

      const body = (() => {
        if (snapshot === undefined) {
          if (phase === 'loading') return ListSkeleton({ label: props.t('loading') })
          return h('div', { class: css.empty, role: 'alert' }, [
            h('h2', null, props.t('loadFailed')),
            h(Button, { variant: 'outline', className: css.emptyAction, onClick: retryLoad }, { default: () => props.t('retry') }),
          ])
        }
        if (bots.length === 0) {
          return h('div', { class: css.empty, role: 'status' }, [
            h(IconPaperPlaneOutlineRegular, { size: 24, className: css.emptyGlyph }),
            h('h2', null, props.t('emptyTitle')),
            h('p', null, props.t('emptyDescription')),
            h(Button, { variant: 'outline', className: css.emptyAction, disabled: !canAdd, onClick: addBot }, { default: () => props.t('addBot') }),
          ])
        }
        return h(
          'ul',
          { class: css.cards, 'aria-label': props.t('list') },
          bots.map(bot =>
            h(BotRow, { key: bot.id, t: props.t, bot, setEnabled: props.setEnabled, onAction: openRowDialog }),
          ),
        )
      })()

      return h('section', { class: css.page, 'aria-label': props.t('title') }, [
        h('div', { class: css.pageScroll }, [
          h('div', { class: css.pageContent }, [
            h('div', { class: css.pageHeading }, [
              h('div', { class: css.headingText }, [
                h('h1', null, props.t('title')),
                h('p', { class: css.intro }, props.t('intro')),
              ]),
              h(
                Button,
                {
                  variant: 'primary',
                  size: 'sm',
                  className: css.headerAction,
                  icon: h(IconPlusOutlineRegular, { size: 13 }),
                  disabled: !canAdd,
                  onClick: addBot,
                },
                { default: () => props.t('addBot') },
              ),
            ]),
            snapshot !== undefined && !canAdd
              ? h('div', { class: css.notice, role: 'status' }, [h('p', null, props.t('noPlatforms'))])
              : null,
            snapshot !== undefined && phase === 'failed'
              ? h('div', { class: css.notice, role: 'alert' }, [
                h('p', null, props.t('loadFailed')),
                h(Button, { variant: 'outline', size: 'sm', onClick: retryLoad }, { default: () => props.t('retry') }),
              ])
              : null,
            body,
          ]),
        ]),
        currentDialog?.kind === 'add'
          ? h(AddBotDialog, {
            t: props.t,
            actions: { create: props.create, provision: props.provision, check: props.check, dispatchChoices: props.dispatchChoices },
            platforms,
            workspaces: workspaces.value,
            onClose: close,
          })
          : null,
        target !== undefined && currentDialog?.kind === 'edit'
          ? h(EditBotDialog, {
            key: target.id,
            t: props.t,
            bot: target,
            onClose: close,
            save: props.save,
            loadChoices: props.dispatchChoices,
            workspaces: workspaces.value,
          })
          : null,
        target !== undefined && currentDialog?.kind === 'check' && readiness.value !== undefined
          ? CheckBotDialog({
            t: props.t,
            bot: target,
            onClose: close,
            check: readiness.value,
            onRetry: () => { startCheck(target.id) },
          })
          : null,
        target !== undefined && currentDialog?.kind === 'secret'
          ? h(SecretDialog, {
            key: target.id,
            t: props.t,
            bot: target,
            onClose: close,
            replaceSecret: props.replaceSecret,
          })
          : null,
        target !== undefined && currentDialog?.kind === 'remove'
          ? RemoveBotDialog({
            t: props.t,
            bot: target,
            onClose: close,
            onConfirm: () => { void props.remove(target.id) },
          })
          : null,
      ])
    }
  },
})
