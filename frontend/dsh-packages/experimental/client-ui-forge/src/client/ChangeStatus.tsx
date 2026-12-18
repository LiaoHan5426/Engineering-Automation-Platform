/**
 * The status control in the header of a change request's changes view.
 */
import { defineComponent, h, ref, useId } from 'vue'
import type { PropType } from 'vue'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ChangeRequestSnapshot } from '@deepseek-ai/dsh-experimental-forge/types'
import { StatusMark } from './ChangeRequestCard.tsx'
import type { NS } from './locales.ts'
import { useMinuteClock } from './minute-clock.ts'
import { useOverlayDismiss } from './overlay-dismiss.ts'
import { ReviewStatus, type StatusActions } from './review-page/ReviewStatus.tsx'
import type { ChangeRequestEntry } from './status.ts'
import css from './ChangeStatus.module.css'

export interface ChangeStatusFacts {
  readonly locale: string
  readonly coarsePointer: boolean
  readonly actions: StatusActions
}

export type BoundStatusActions = {
  readonly [K in Exclude<keyof StatusActions, 'openLink' | 'viewChanges'>]-?: NonNullable<StatusActions[K]>
}

export interface ChangeStatusProps extends ChangeStatusFacts, PropsLocale<typeof NS> {
  readonly entry: ChangeRequestEntry
  readonly snapshot: ChangeRequestSnapshot
}

const StatusBlocks = defineComponent({
  name: 'ChangeStatusBlocks',
  props: {
    entry: { type: Object as PropType<ChangeRequestEntry>, required: true },
    snapshot: { type: Object as PropType<ChangeRequestSnapshot>, required: true },
    locale: { type: String, required: true },
    coarsePointer: { type: Boolean, required: true },
    actions: { type: Object as PropType<StatusActions>, required: true },
    t: { type: Function as PropType<ChangeStatusProps['t']>, required: true },
  },
  setup(props) {
    const now = useMinuteClock()
    return () =>
      ReviewStatus({
        frame: props.entry,
        snapshot: props.snapshot,
        name: props.snapshot.title,
        now: now.value,
        actions: props.actions,
        locale: props.locale,
        coarsePointer: props.coarsePointer,
        threads: false,
        t: props.t,
      })
  },
})

/**
 * Render the button and, while open, the panel.
 */
export const ChangeStatus = defineComponent({
  name: 'ChangeStatus',
  props: {
    entry: { type: Object as PropType<ChangeRequestEntry>, required: true },
    snapshot: { type: Object as PropType<ChangeRequestSnapshot>, required: true },
    locale: { type: String, required: true },
    coarsePointer: { type: Boolean, required: true },
    actions: { type: Object as PropType<StatusActions>, required: true },
    t: { type: Function as PropType<ChangeStatusProps['t']>, required: true },
  },
  setup(props) {
    const open = ref(false)
    const button = ref<HTMLButtonElement | null>(null)
    const panel = ref<HTMLDivElement | null>(null)
    const id = useId()
    const close = (): void => { open.value = false }
    const dismiss = useOverlayDismiss(() => open.value, close, panel, button)

    return () => {
      const label = props.t('change.status')
      return h('span', { class: css.control, onPointerdownCapture: dismiss.onPointerDownCapture, onKeydown: dismiss.onKeyDown }, [
        h(Tooltip, { label, side: 'bottom', portal: true, delayMs: 500, disabled: open.value }, {
          default: () =>
            h('button', {
              ref: button,
              type: 'button',
              class: css.toggle,
              'aria-label': label,
              'aria-expanded': open.value,
              'aria-controls': open.value ? id : undefined,
              'data-forge-change-status': '',
              onClick: () => { open.value = !open.value },
            }, [h(StatusMark, { snapshot: props.snapshot })]),
        }),
        open.value
          ? h('div', {
            ref: panel,
            id,
            class: css.panel,
            role: 'group',
            'aria-label': label,
            tabindex: -1,
            'data-forge-change-status-menu': '',
          }, [
            h(StatusBlocks, {
              entry: props.entry,
              snapshot: props.snapshot,
              locale: props.locale,
              coarsePointer: props.coarsePointer,
              actions: props.actions,
              t: props.t,
            }),
          ])
          : null,
      ])
    }
  },
})
