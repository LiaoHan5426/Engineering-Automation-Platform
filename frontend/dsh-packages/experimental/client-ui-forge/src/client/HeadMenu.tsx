/**
 * Picker of the branch the local changes view shows.
 */
import { defineComponent } from 'vue'
import type { PropType } from 'vue'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { ForgeBaseBranch, ForgeBaseBranches } from '../types.ts'
import { branchSearchStatus } from './branch-search.tsx'
import { BranchPicker, useBranchPicker, type BranchPickerGroup } from './BranchPicker.tsx'
import type { ChangesHead } from './changes-store.ts'
import type { NS } from './locales.ts'
import css from './BaseMenu.module.css'

export interface HeadMenuProps extends PropsLocale<typeof NS> {
  readonly chosen: ChangesHead | null
  readonly own: string
  readonly missing: boolean
  readonly visible: boolean
  readonly list: (query: string, signal: AbortSignal) => Promise<RemoteResult<ForgeBaseBranches>>
  readonly choose: (head: ChangesHead | null) => void
}

/**
 * Render the trigger and, while open, the searchable menu.
 */
export const HeadMenu = defineComponent({
  name: 'ForgeHeadMenu',
  props: {
    chosen: { type: Object as PropType<ChangesHead | null>, default: null },
    own: { type: String, required: true },
    missing: { type: Boolean, required: true },
    visible: { type: Boolean, required: true },
    list: { type: Function as PropType<HeadMenuProps['list']>, required: true },
    choose: { type: Function as PropType<HeadMenuProps['choose']>, required: true },
    t: { type: Function as PropType<HeadMenuProps['t']>, required: true },
  },
  setup(props) {
    const state = useBranchPicker(() => props.visible, (q, s) => props.list(q, s))

    return () => {
      const listing = state.listing.value
      const value = listing?.ok === true ? listing.value : null
      const needle = state.query.value.trim().toLowerCase()
      const matches = (name: string): boolean => name.toLowerCase().includes(needle)
      const options = (branches: readonly ForgeBaseBranch[]) =>
        branches.filter(branch => matches(branch.name)).map(branch => ({
          key: branch.ref,
          name: branch.name,
          value: { ref: branch.ref, name: branch.name, worktree: branch.worktree ?? null },
          ...(branch.worktree === undefined ? {} : { tag: props.t('checkout.worktree'), title: branch.worktree }),
        }))
      const groups: BranchPickerGroup<ChangesHead | null>[] = [
        {
          id: 'own',
          label: props.t('diff.head.own'),
          plain: true,
          options: matches(props.own) ? [{ key: '', name: props.own, value: null, tag: props.t('diff.head.own') }] : [],
        },
        { id: 'local', label: props.t('diff.base.local'), options: options(value?.local ?? []) },
        { id: 'remote', label: props.t('diff.base.remote'), options: options(value?.remote ?? []) },
      ].filter(group => group.options.length > 0)

      const name = props.chosen?.name ?? props.own
      return BranchPicker({
        state,
        label: props.t('diff.head.aria', { head: name }),
        name,
        missing: props.missing,
        anchorClassName: css.headAnchor,
        triggerMark: { 'data-forge-head': props.chosen?.ref ?? '' },
        menuMark: { 'data-forge-head-menu': '' },
        searchLabel: props.t('diff.base.search'),
        status: branchSearchStatus({ listing, empty: groups.length === 0, retry: state.retry, className: css.status, t: props.t }),
        groups,
        chosen: props.chosen?.ref ?? '',
        choose: props.choose,
        note: props.t('diff.head.note'),
      })
    }
  },
})
