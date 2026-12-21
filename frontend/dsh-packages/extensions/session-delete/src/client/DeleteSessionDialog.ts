/** Confirmation dialog and deleted toast mounted in `shell.overlay`. */

import { defineComponent, h, onBeforeUnmount, shallowRef, type DefineComponent } from 'vue'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SessionDeleteState } from './controller.ts'
import type { SessionDeleteKey } from './locales.ts'

export interface DeleteSessionDialogInjected {
  readonly store: SnapshotStore<SessionDeleteState>
  readonly onCancel: () => void
  readonly onConfirm: () => Promise<boolean>
  readonly t: (key: SessionDeleteKey) => string
}

export const DeleteSessionDialog = defineComponent(
  (props: DeleteSessionDialogInjected) => {
    const stateRef = shallowRef(props.store.getSnapshot())
    const stop = props.store.subscribe(() => {
      stateRef.value = props.store.getSnapshot()
    })
    onBeforeUnmount(stop)

    return () => {
      const state = stateRef.value
      const target = state.target
      const description =
        target === null
          ? ''
          : target.displayTitle.trim().length > 0
            ? props.t('dialog.description').replace('{title}', () => target.displayTitle)
            : props.t('dialog.descriptionUntitled')

      return [
        target !== null
          ? h(
            Modal,
            {
              open: true,
              title: props.t('dialog.title'),
              onClose: props.onCancel,
            },
            {
              default: () => [
                h(
                  'p',
                  {
                    style: {
                      margin: '0 0 12px',
                      fontSize: '14px',
                      lineHeight: '22px',
                      color: 'var(--dsw-alias-label-secondary)',
                    },
                  },
                  description,
                ),
                state.error === null
                  ? null
                  : h(
                    'p',
                    {
                      role: 'alert',
                      style: {
                        margin: '0',
                        fontSize: '12px',
                        lineHeight: '18px',
                        color: 'var(--dsw-alias-state-error-primary)',
                      },
                    },
                    props.t('error.failed'),
                  ),
              ],
              footer: () => [
                h(
                  Button,
                  {
                    variant: 'secondary',
                    disabled: state.deleting,
                    onClick: props.onCancel,
                  },
                  { default: () => props.t('dialog.cancel') },
                ),
                h(
                  Button,
                  {
                    variant: 'primary',
                    disabled: state.deleting,
                    onClick: () => {
                      void props.onConfirm()
                    },
                  },
                  {
                    default: () =>
                      state.deleting ? props.t('dialog.deleting') : props.t('dialog.confirm'),
                  },
                ),
              ],
            },
          )
          : null,
        state.lastDeletedSessionId !== null
          ? h(
            'div',
            {
              role: 'status',
              style: {
                position: 'fixed',
                bottom: '20px',
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: '1000',
                padding: '8px 14px',
                borderRadius: 'var(--dsw-radius-md)',
                background: 'var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base))',
                border: '0.5px solid var(--dsw-alias-border-l3)',
                color: 'var(--dsw-alias-label-primary)',
                fontSize: '13px',
              },
            },
            props.t('toast.deleted'),
          )
          : null,
      ]
    }
  },
  {
    name: 'DeleteSessionDialog',
    props: ['store', 'onCancel', 'onConfirm', 't'],
  },
) as unknown as DefineComponent<DeleteSessionDialogInjected>
