/**
 * The frame the two branch pickers of the local changes header share.
 */
import { computed, h, ref } from 'vue'
import type { ComputedRef, VNodeChild } from 'vue'
import clsx from 'clsx'
import {
  IconBranchOutlineRegular, IconCheckOutlineRegular, IconChevronDownOutlineRegular,
  IconWarningTriangleOutlineRegular, Menu, MenuItemButton, Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import { useBranchSearch, type BranchSearch } from './branch-search.tsx'
import css from './BaseMenu.module.css'

export interface BranchPickerOption<T> {
  readonly key: string
  readonly name: string
  readonly value: T
  readonly tag?: string
  readonly title?: string
}

export interface BranchPickerGroup<T> {
  readonly id: string
  readonly label: string
  readonly plain?: boolean
  readonly options: readonly BranchPickerOption<T>[]
}

export type PickerMark = Readonly<Record<`data-${string}`, string>>

export interface BranchPickerState<L> extends BranchSearch<L> {
  readonly shown: ComputedRef<boolean>
  readonly close: () => void
  readonly toggle: () => void
}

/**
 * Keep a picker's menu and its search.
 */
export function useBranchPicker<L>(
  visible: () => boolean,
  list: (query: string, signal: AbortSignal) => Promise<RemoteResult<L>>,
): BranchPickerState<L> {
  const open = ref(false)
  const shown = computed(() => visible() && open.value)
  const search = useBranchSearch(() => shown.value, list)
  const close = (): void => {
    open.value = false
    search.reset()
  }
  return {
    ...search,
    shown,
    close,
    toggle: () => { if (shown.value) close(); else open.value = true },
  }
}

export interface BranchPickerProps<T, L> {
  readonly state: BranchPickerState<L>
  readonly label: string
  readonly name: string
  readonly missing: boolean
  readonly anchorClassName: string | undefined
  readonly triggerMark: PickerMark
  readonly menuMark: PickerMark
  readonly searchLabel: string
  readonly status: VNodeChild
  readonly groups: readonly BranchPickerGroup<T>[]
  readonly chosen: string
  readonly choose: (value: T) => void
  readonly note: string
}

function renderPickerRow<T>({ option, chosen, choose, close }: {
  readonly option: BranchPickerOption<T>
  readonly chosen: string
  readonly choose: (value: T) => void
  readonly close: () => void
}) {
  const selected = option.key === chosen
  const select = (): void => {
    close()
    if (option.key !== chosen) choose(option.value)
  }
  return h(
    MenuItemButton,
    { key: option.key, icon: h(IconBranchOutlineRegular, { size: 14 }), current: selected, onSelect: select },
    {
      default: () =>
        h('span', { class: css.option, title: option.title }, [
          h('span', { class: css.name }, option.name),
          option.tag !== undefined ? h('span', { class: css.tag }, option.tag) : null,
          selected ? h(IconCheckOutlineRegular, { size: 14, className: css.check }) : null,
        ]),
    },
  )
}

/**
 * Render a branch picker: the trigger and, while open, the portalled menu.
 */
export function BranchPicker<T, L>({
  state, label, name, missing, anchorClassName, triggerMark, menuMark, searchLabel, status, groups, chosen, choose, note,
}: BranchPickerProps<T, L>) {
  return h(
    Menu,
    {
      open: state.shown.value,
      portal: true,
      dense: true,
      align: 'start',
      ...(anchorClassName === undefined ? {} : { className: anchorClassName }),
      listClassName: css.menu,
      onClose: state.close,
      search: { label: searchLabel, value: state.query.value, onChange: state.setQuery, skipAutoFocusOnTouch: true },
      anchor: h(
        Tooltip,
        { label, side: 'bottom', portal: true, delayMs: 500 },
        {
          default: () =>
            h(
              'button',
              {
                type: 'button',
                class: clsx(css.trigger, missing && css.missing),
                'aria-haspopup': 'menu',
                'aria-expanded': state.shown.value,
                'aria-label': label,
                ...triggerMark,
                onClick: state.toggle,
              },
              [
                missing ? h(IconWarningTriangleOutlineRegular, { size: 12, className: css.warning }) : null,
                h('span', { class: css.triggerName, 'data-fold-floor': '' }, name),
                h(IconChevronDownOutlineRegular, { size: 12 }),
              ],
            ),
        },
      ),
    },
    {
      default: () =>
        h('div', { class: css.root, ...menuMark }, [
          h('div', { class: css.rows }, [
            status !== null && status !== undefined
              ? status
              : groups.map(group =>
                h('div', { key: group.id, role: 'group', 'aria-label': group.label }, [
                  group.plain !== true ? h('div', { class: css.label, role: 'presentation' }, group.label) : null,
                  ...group.options.map(option => renderPickerRow({ option, chosen, choose, close: state.close })),
                ]),
              ),
          ]),
          h('div', { class: css.note }, note),
        ]),
    },
  )
}
