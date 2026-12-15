/** Account authorization dialog; errors allow retry after cancelling any active attempt. */
import { defineComponent, h, shallowRef, watch, type PropType } from 'vue'
import { Button, IconCloseOutlineRegular, IconLoadingOutlineRegular, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { AccountSnapshot } from './AccountSection.ts'
import type { SignInAttemptId } from '@deepseek-ai/dsh-deepseek-account/types'
import type { AccountKey } from './locales.ts'
import { authorizeUrlWithTheme } from './authorize-url.ts'
import css from './SignInDialog.module.css'

/** @param props - safe account state, localized copy, and user actions. @returns login dialog. */
export const SignInDialog = defineComponent({
  name: 'SignInDialog',
  props: {
    account: { type: Object as PropType<AccountSnapshot>, required: true },
    colorScheme: { type: String as PropType<'light' | 'dark'>, required: true },
    start: { type: Function as PropType<() => Promise<void>>, required: true },
    cancel: { type: Function as PropType<(id: SignInAttemptId) => Promise<void>>, required: true },
    close: { type: Function as PropType<() => void>, required: true },
    useApiKey: { type: Function as PropType<() => void>, required: true },
    t: { type: Function as PropType<(key: AccountKey) => string>, required: true },
  },
  setup(props) {
    const busy = shallowRef(false)
    const failed = shallowRef(false)
    const copyResult = shallowRef<{ messageKey: 'copiedLink' | 'copyFailed' } | null>(null)

    watch(() => [props.account.view?.attempt?.id, props.account.view?.attempt?.authorizeUrl], () => {
      copyResult.value = null
    })

    watch(copyResult, (val, _prev, onCleanup) => {
      if (val === null) return
      const timer = setTimeout(() => { copyResult.value = null }, 2000)
      onCleanup(() => { clearTimeout(timer) })
    })

    watch(() => props.account.view?.status, (status) => {
      if (status === 'credential-stored') props.close()
    }, { immediate: true })

    const run = async (action: () => Promise<void>): Promise<void> => {
      busy.value = true
      failed.value = false
      try { await action() } catch { failed.value = true } finally { busy.value = false }
    }

    const copyLink = async (authorizeUrl: string) => {
      try {
        await navigator.clipboard.writeText(authorizeUrlWithTheme(authorizeUrl, props.colorScheme))
        copyResult.value = { messageKey: 'copiedLink' }
      } catch {
        copyResult.value = { messageKey: 'copyFailed' }
      }
    }

    return () => {
      const attempt = props.account.view?.attempt
      const authorizeUrl = attempt?.authorizeUrl
      const phase = attempt?.phase
      const active = busy.value || phase === 'initializing' || phase === 'waiting-browser' || phase === 'exchanging' || phase === 'committing'
      const expired = phase === 'expired'
      const localFailure = failed.value || props.account.loginFailed || props.account.failed
      const error = localFailure || phase === 'failed'
      const failureKey: AccountKey = !localFailure && phase === 'failed' && attempt?.errorCode === 'no-response' ? 'noResponse' : 'failed'
      const waiting = active && !error
      const committing = phase === 'committing'

      const dismiss = (): void => {
        if (committing || busy.value) return
        if (active && attempt) void run(async () => { await props.cancel(attempt.id); props.close() })
        else props.close()
      }

      const retry = async (): Promise<void> => {
        if (active && attempt) await props.cancel(attempt.id)
        await props.start()
      }

      const startSignIn = (): void => { void run(retry) }
      const title = error ? props.t('failureTitle') : active ? props.t('browserTitle') : expired ? props.t('timeoutTitle') : props.t('loginTitle')

      return h(Modal, { open: true, headless: true, title, onClose: dismiss, className: css.dialog ?? '' }, {
        default: () => [
          h('div', { class: css.content }, [
            h('div', { class: css.header }, [
              h('h2', { class: css.title }, [title]),
              h('button', { type: 'button', class: css.close, 'aria-label': props.t('close'), onClick: dismiss }, [
                h(IconCloseOutlineRegular, { size: 14 }),
              ]),
            ]),
            waiting
              ? h('p', { class: css.description }, [
                props.t('browserPrompt'),
                h('button', {
                  type: 'button',
                  class: css.link,
                  disabled: !authorizeUrl,
                  onClick: authorizeUrl ? () => { void copyLink(authorizeUrl) } : undefined,
                }, [props.t(copyResult.value?.messageKey ?? 'copyLink')]),
                props.t('browserDescription'),
              ])
              : h('p', { class: css.description }, [
                error ? props.t(failureKey) : expired ? props.t('timeoutDescription') : props.t('loginDescription'),
              ]),
          ]),
          h('div', { class: css.actions }, [
            h(Button, {
              variant: 'outline',
              className: css.secondaryButton ?? '',
              disabled: committing || busy.value,
              onClick: active ? dismiss : props.useApiKey,
            }, { default: () => [props.t(active ? 'cancel' : 'addApiKey')] }),
            h(Button, {
              variant: 'primary',
              className: css.primaryButton ?? '',
              disabled: busy.value || committing || waiting || props.account.view === undefined,
              'aria-label': waiting ? props.t('waiting') : undefined,
              onClick: startSignIn,
            }, {
              default: () => [waiting ? h(IconLoadingOutlineRegular, { className: css.spinner ?? '' }) : props.t(expired || error ? 'retry' : 'signIn')],
            }),
          ]),
        ],
      })
    }
  },
})
