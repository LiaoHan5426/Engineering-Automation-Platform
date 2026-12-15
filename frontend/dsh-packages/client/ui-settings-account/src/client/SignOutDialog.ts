/** Account sign-out confirmation with the current task impact. */
import { defineComponent, h, shallowRef, type PropType } from 'vue'
import { Button, IconCloseOutlineRegular, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { AccountKey } from './locales.ts'
import css from './SignInDialog.module.css'

/** @param props - task impact at opening, localized copy, and account actions. @returns sign-out confirmation. */
export const SignOutDialog = defineComponent({
  name: 'SignOutDialog',
  props: {
    running: { type: [Boolean, String] as PropType<boolean | 'unknown'>, required: true },
    signOut: { type: Function as PropType<() => Promise<void>>, required: true },
    close: { type: Function as PropType<() => void>, required: true },
    t: { type: Function as PropType<(key: AccountKey) => string>, required: true },
  },
  setup(props) {
    const busy = shallowRef(false)
    const failed = shallowRef(false)
    const dismiss = (): void => { if (!busy.value) props.close() }
    const confirm = async (): Promise<void> => {
      busy.value = true
      failed.value = false
      try { await props.signOut(); props.close() }
      catch { failed.value = true }
      finally { busy.value = false }
    }
    const startSignOut = (): void => { void confirm() }

    return () => h(Modal, { open: true, headless: true, title: props.t('signOut'), onClose: dismiss, className: css.dialog ?? '' }, {
      default: () => [
        h('div', { class: css.content }, [
          h('div', { class: css.header }, [
            h('h2', { class: css.title }, [props.t('signOut')]),
            h('button', { type: 'button', class: css.close, 'aria-label': props.t('close'), disabled: busy.value, onClick: dismiss }, [
              h(IconCloseOutlineRegular, { size: 14 }),
            ]),
          ]),
          h('p', { class: css.description }, [
            props.t(props.running === 'unknown' ? 'signOutUnknownDescription' : props.running ? 'signOutRunningDescription' : 'signOutDescription'),
          ]),
          failed.value && h('p', { class: css.description, role: 'alert' }, [props.t('failed')]),
        ]),
        h('div', { class: css.actions }, [
          h(Button, { variant: 'outline', className: css.secondaryButton ?? '', disabled: busy.value, onClick: dismiss }, {
            default: () => [props.t('cancel')],
          }),
          h(Button, { variant: 'primary', className: css.primaryButton ?? '', disabled: busy.value, onClick: startSignOut }, {
            default: () => [props.t('signOut')],
          }),
        ]),
      ],
    })
  },
})
