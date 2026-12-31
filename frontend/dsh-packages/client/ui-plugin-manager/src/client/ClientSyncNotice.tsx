/** This page's client plugin synchronization failures with a retry action. */
import { defineComponent, h, ref, shallowRef, watchEffect } from 'vue'
import { Button, StateDot } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ClientEntryState } from '@deepseek-ai/dsh-client-modules/client'
import type { Translate } from './presentation.ts'
import css from './PluginManagerPage.module.css'

/**
 * Show client plugin synchronization failures reported by the page's module system; it is independent of the Host's bundle list.
 * @param props - the latest synchronization state, the page copy and retry callback.
 * @returns the failure notice card, or null when no entries failed.
 */
export const ClientSyncNotice = defineComponent(
  (props: { readonly sync: ClientEntryState; readonly t: Translate; readonly retry: () => void }) => {
    const settled = shallowRef(props.sync.failures)
    const expanded = ref(false)
    const retried = ref(false)

    watchEffect(() => {
      if (!props.sync.syncing && settled.value !== props.sync.failures) {
        settled.value = props.sync.failures
      }
      if (!props.sync.syncing && props.sync.failures.length === 0) {
        retried.value = false
      }
    })

    const onRetry = () => {
      if (props.sync.syncing || retried.value) return
      retried.value = true
      props.retry()
    }

    return () => {
      const failures =
        props.sync.syncing && props.sync.failures.length === 0
          ? settled.value
          : props.sync.failures
      if (failures.length === 0) return null
      return h('div', { class: css.readError, 'data-client-sync-failure': '' }, [
        h('div', { role: 'alert' }, [
          h(
            'button',
            {
              type: 'button',
              'aria-expanded': expanded.value,
              onClick: () => {
                expanded.value = !expanded.value
              },
            },
            props.t('clientSyncSummary'),
          ),
        ]),
        expanded.value
          ? h('div', null, [
              props.t('clientSyncFailed'),
              h(
                'ul',
                { class: css.failureList },
                failures.map(failure =>
                  h('li', { key: failure.id }, [
                    h('span', null, failure.id),
                    h('span', null, failure.message),
                  ]),
                ),
              ),
              h(
                Button,
                {
                  variant: 'outline',
                  size: 'sm',
                  disabled: props.sync.syncing || retried.value,
                  'aria-busy': props.sync.syncing ? 'true' : undefined,
                  'aria-label': props.t('clientSyncRetry'),
                  onClick: onRetry,
                },
                {
                  default: () => [
                    props.sync.syncing ? h(StateDot, { state: 'ongoing' }) : null,
                    props.t('retry'),
                  ],
                },
              ),
            ])
          : null,
      ])
    }
  },
  { props: ['sync', 't', 'retry'] },
)
