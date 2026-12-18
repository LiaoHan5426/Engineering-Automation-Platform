/** Searchable editable shortcut reference and its General Settings row. */
import { computed, defineComponent, Fragment, h, onUnmounted, shallowRef, watch, type PropType } from 'vue'
import {
  Button,
  IconCloseOutlineRegular,
  IconRefreshOutlineRegular,
  Modal,
  ShortcutKeys,
  Tooltip,
  Toast,
  focusWithoutRing,
  isBehindModal,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import { TextSearchIndex } from '@deepseek-ai/dsh-util-text-search'
import type { InjectFace, PropsLocale, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { ShortcutCatalogEntry, ShortcutPlatform, Shortcuts } from '@deepseek-ai/dsh-client-shortcuts/client'
import { ShortcutEditor } from './Editor.tsx'
import { ShortcutIcon } from './Icons.tsx'
import { shortcutFailure, shortcutReadFailure } from './feedback.ts'
import type { createShortcutsStore } from './store.ts'
import css from './Reference.module.css'

export interface ReferenceInjected {
  platform: ShortcutPlatform
  runtime: Shortcuts['runtime']
  edit: Shortcuts['edit']
  recording: Shortcuts['recording']
  describeBinding: Shortcuts['describeBinding']
  hooks: {
    catalog: ObservableSnapshot<readonly ShortcutCatalogEntry[]>
    config: Shortcuts['config']
    fixedCatalog: Shortcuts['fixedCatalog']
  }
}
type Store = PropsStore<ReturnType<typeof createShortcutsStore>>
type Locale = PropsLocale<'shortcuts'>

const coreActionOrder = new Map<string, number>(
  [
    'shortcuts.open',
    'session.new',
    'sidebar.left.toggle',
    'session.search',
    'workspace.add',
    'session.rename',
    'session.fork',
    'session.archive',
    'settings.open',
    'fontSize.increase',
    'fontSize.decrease',
    'workspace.openLocal',
    'sidebar.right.toggle',
    'workspace.files',
    'browser.new',
    'terminal.new',
    'pane.split',
    'pane.fullscreen.toggle',
    'page.refresh',
    'page.close',
  ].map((id, index) => [id, index]),
)

export const ShortcutsRow = defineComponent({
  name: 'ShortcutsRow',
  inheritAttrs: false,
  props: {
    actions: { type: Object as PropType<Store['actions']>, required: true },
    t: { type: Function as PropType<Locale['t']>, required: true },
    useCatalog: { type: Function as PropType<InjectFace<ReferenceInjected>['useCatalog']>, required: true },
  },
  setup(props) {
    const shortcut = props.useCatalog((rows) => rows.find((row) => row.id === 'shortcuts.open'))
    return () => {
      const s = shortcut.value
      return h('div', { class: css.setting }, [
        h('div', { class: css.settingText }, [
          h('div', { class: css.settingTitle }, props.t('settings')),
          h('p', { class: css.settingDescription }, props.t('description')),
        ]),
        h(
          Tooltip,
          { disabled: !s?.keys.length, label: props.t('global-hint'), ...(s?.keys === undefined ? {} : { shortcutKeys: s.keys }) },
          {
            default: () =>
              h(
                'button',
                {
                  class: css.button,
                  type: 'button',
                  'aria-label': props.t('view'),
                  'aria-keyshortcuts': s?.aria,
                  onClick: () => {
                    props.actions.open()
                  },
                },
                props.t('view'),
              ),
          },
        ),
      ])
    }
  },
})

export const ShortcutReference = defineComponent({
  name: 'ShortcutReference',
  inheritAttrs: false,
  props: {
    useStore: { type: Function as PropType<Store['useStore']>, required: true },
    actions: { type: Object as PropType<Store['actions']>, required: true },
    useCatalog: { type: Function as PropType<InjectFace<ReferenceInjected>['useCatalog']>, required: true },
    useConfig: { type: Function as PropType<InjectFace<ReferenceInjected>['useConfig']>, required: true },
    useFixedCatalog: { type: Function as PropType<InjectFace<ReferenceInjected>['useFixedCatalog']>, required: true },
    platform: { type: String as PropType<ShortcutPlatform>, required: true },
    runtime: { type: String as PropType<Shortcuts['runtime']>, required: true },
    edit: { type: Function as PropType<Shortcuts['edit']>, required: true },
    recording: { type: Function as PropType<Shortcuts['recording']>, required: true },
    describeBinding: { type: Function as PropType<Shortcuts['describeBinding']>, required: true },
    t: { type: Function as PropType<Locale['t']>, required: true },
  },
  setup(props) {
    const storeState = props.useStore((state) => state)
    const catalog = props.useCatalog((value) => value)
    const config = props.useConfig((value) => value)
    const fixedCatalog = props.useFixedCatalog((value) => value)
    const target = shallowRef<ShortcutCatalogEntry | null>(null)
    const resetRevision = shallowRef<typeof config.value.revision | null>(null)
    const busy = shallowRef(false)
    const toast = shallowRef<{ text: string; error: boolean; seq: number } | null>(null)
    let mounted = true
    const search = shallowRef<HTMLInputElement | null>(null)

    onUnmounted(() => {
      mounted = false
    })

    const dismissToast = (): void => {
      toast.value = null
    }
    const notify = (text: string, error = false): void => {
      const previous = toast.value
      if (error && previous?.error && previous.text === text) return
      toast.value = { text, error, seq: (previous?.seq ?? 0) + 1 }
    }

    watch(
      [() => storeState.value.open, config],
      ([open, cfg]) => {
        if (open && cfg.status === 'unreadable') notify(shortcutReadFailure(cfg, props.runtime, props.t), true)
        if (!open) resetRevision.value = null
      },
      { immediate: true },
    )

    const closeEditor = (): void => {
      target.value = null
      const dialog = search.value?.closest<HTMLElement>('[role="dialog"]')
      if (dialog != null) focusWithoutRing(dialog, { preventScroll: true })
    }

    const closeReference = (): void => {
      if (busy.value) return
      if (resetRevision.value !== null) resetRevision.value = null
      else if (target.value !== null) closeEditor()
      else props.actions.close()
    }

    const persist: Shortcuts['edit'] = async (...args) => {
      busy.value = true
      const result = await props.edit(...args)
      if (mounted) busy.value = false
      return result
    }

    const resetAll = async (): Promise<void> => {
      if (resetRevision.value === null) return
      const result = await persist({ type: 'reset-all' }, resetRevision.value)
      if (!mounted) return
      if (result.status === 'saved' || result.status === 'stale') resetRevision.value = null
      notify(
        result.status === 'saved'
          ? props.t('reset-saved')
          : result.status === 'write-failed'
            ? props.t('reset-failed')
            : shortcutFailure(result, catalog.value, props.t, props.runtime),
        result.status !== 'saved',
      )
    }

    watch(
      [() => storeState.value.open, () => storeState.value.focusRequest, search],
      ([open]) => {
        const input = search.value
        if (open && input !== null && !isBehindModal(input)) focusWithoutRing(input)
      },
      { flush: 'post', immediate: true },
    )

    const entryIndex = computed(
      () =>
        new TextSearchIndex(
          [
            ...catalog.value.map((row) => ({
              ...row,
              names: [
                ...row.aliases,
                row.keys.filter((key) => key !== '+').join('+'),
                row.keys.filter((key) => key !== '+').join(''),
                row.aria ?? '',
                row.aria?.replace('Meta', 'Cmd') ?? '',
              ],
              group: 'application' as const,
            })),
            ...fixedCatalog.value.map((row) => ({ ...row, names: [row.id, row.keys.join(' ')] })),
          ].sort(
            (left, right) =>
              Number(left.id === 'response.stop') - Number(right.id === 'response.stop') ||
              (coreActionOrder.get(left.id) ?? coreActionOrder.size) -
                (coreActionOrder.get(right.id) ?? coreActionOrder.size) ||
              Number(left.id > right.id) - Number(left.id < right.id),
          ),
          (row) => ({ fuzzy: [row.label, ...row.names] }),
        ),
    )

    const modifiedCount = computed(
      () => Object.keys(config.value.document.profiles[`${props.runtime}:${props.platform}`] ?? {}).length,
    )

    watch(
      [() => storeState.value.open, resetRevision, modifiedCount, search],
      ([open, rev, count]) => {
        const input = search.value
        if (open && rev === null && count === 0 && document.activeElement === document.body && input !== null) {
          focusWithoutRing(input)
        }
      },
      { flush: 'post', immediate: true },
    )

    return () => {
      const { open, query } = storeState.value
      const matches = entryIndex.value.search(query)
      const editorProps = {
        useCatalog: props.useCatalog,
        useConfig: props.useConfig,
        useFixedCatalog: props.useFixedCatalog,
        platform: props.platform,
        runtime: props.runtime,
        edit: persist,
        recording: props.recording,
        describeBinding: props.describeBinding,
        t: props.t,
        onClose: closeEditor,
        onSaved: () => {
          notify(props.t('saved'))
          closeEditor()
        },
        onError: (message: string) => {
          notify(message, true)
        },
      }
      return h(Fragment, null, [
        h(
          Modal,
          {
            open,
            onClose: closeReference,
            title: props.t('title'),
            headless: true,
            shortcutModal: 'shortcuts',
            className: css.dialog as string,
          },
          {
            default: () =>
              h(
                'div',
                {
                  class: css.contents,
                  onPointerdownCapture: (event: PointerEvent) => {
                    if (
                      target.value === null ||
                      busy.value ||
                      (event.target as Partial<Element>).closest?.(
                        'button, input, a, [contenteditable="true"], [role="group"]',
                      ) !== null
                    ) {
                      return
                    }
                    event.preventDefault()
                    closeEditor()
                  },
                },
                [
                  h('header', { class: css.header }, [
                    h('h2', { class: css.title }, props.t('title')),
                    h(
                      'button',
                      {
                        type: 'button',
                        class: css.close,
                        'aria-label': props.t('close'),
                        disabled: busy.value,
                        onClick: closeReference,
                      },
                      [h(IconCloseOutlineRegular, { size: 14 })],
                    ),
                  ]),
                  h('div', { class: css.searchRow }, [
                    h('div', { class: css.searchField, role: 'search', 'aria-label': props.t('search') }, [
                      h(
                        'svg',
                        { class: css.searchIcon, width: '14', height: '14', viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': 'true' },
                        [
                          h('path', {
                            d: 'M10.28 5.86536C10.28 3.41381 8.29245 1.42644 5.84094 1.42627C3.38929 1.42627 1.40186 3.4137 1.40186 5.86536C1.40203 8.31686 3.38939 10.3044 5.84094 10.3044C8.29234 10.3043 10.2799 8.31676 10.28 5.86536ZM11.4174 5.86536C11.4172 8.94498 8.92057 11.4416 5.84094 11.4418C2.76117 11.4418 0.263843 8.94509 0.263672 5.86536C0.263672 2.78548 2.76106 0.288086 5.84094 0.288086C8.92067 0.288258 11.4174 2.78559 11.4174 5.86536Z',
                            fill: 'currentColor',
                          }),
                          h('path', {
                            d: 'M13.7372 12.9078L12.9323 13.7127L9.9732 10.7536L10.7781 9.94867L13.7372 12.9078Z',
                            fill: 'currentColor',
                          }),
                        ],
                      ),
                      h('input', {
                        ref: search,
                        'data-modal-autofocus': '',
                        class: css.search,
                        type: 'search',
                        'aria-label': props.t('search'),
                        placeholder: props.t('search'),
                        value: query,
                        onInput: (event: Event) => {
                          if (event.target instanceof HTMLInputElement) props.actions.search(event.target.value)
                        },
                      }),
                      query !== ''
                        ? h(
                            'button',
                            {
                              type: 'button',
                              class: css.clearSearch,
                              'aria-label': props.t('clear-search'),
                              onClick: () => {
                                props.actions.search('')
                                search.value?.focus()
                              },
                            },
                            [h(IconCloseOutlineRegular, { size: 10 })],
                          )
                        : null,
                    ]),
                  ]),
                  h('div', { class: css.list, 'aria-busy': config.value.status === 'loading' }, [
                    ...(['application', 'input', 'menus', 'approval'] as const).map((group) => {
                      const rows = matches.filter((row) => row.group === group)
                      if (rows.length === 0) return null
                      return h('section', { key: group, 'aria-label': props.t(group) }, [
                        group !== 'application' ? h('h3', { class: css.group }, props.t(group)) : null,
                        h(
                          'ul',
                          { class: css.rows },
                          rows.map((row) =>
                            h('li', { key: row.id, class: css.row }, [
                              'modified' in row && target.value?.id !== row.id
                                ? h('button', {
                                    type: 'button',
                                    class: css.rowButton,
                                    'aria-label': props.t('edit-label', { command: row.label }),
                                    disabled: busy.value || config.value.status !== 'ready',
                                    onClick: () => {
                                      target.value = row
                                    },
                                  })
                                : null,
                              h('span', { class: css.commandLabel }, row.label),
                              h(
                                'span',
                                { class: css.binding },
                                'modified' in row
                                  ? target.value?.id === row.id
                                    ? h(ShortcutEditor, { key: row.id, target: row, ...editorProps })
                                    : [
                                        h('span', { class: css.rowActions }, [h(ShortcutIcon, { kind: 'edit' })]),
                                        row.keys.length === 0
                                          ? h('span', { class: css.unbound }, props.t('unbound'))
                                          : h(ShortcutKeys, { keys: row.keys, className: css.keyBadge }),
                                      ]
                                  : h(ShortcutKeys, { keys: row.keys, className: css.fixedKeyBadge }),
                              ),
                            ]),
                          ),
                        ),
                      ])
                    }),
                    matches.length === 0 ? h('p', { class: css.hint, role: 'status' }, props.t('empty')) : null,
                  ]),
                  h('footer', { class: css.footer }, [
                    h(
                      'button',
                      {
                        type: 'button',
                        class: css.resetAll,
                        disabled: busy.value || config.value.status !== 'ready' || modifiedCount.value === 0,
                        onClick: (event: MouseEvent) => {
                          ;(event.currentTarget as HTMLElement).focus()
                          target.value = null
                          resetRevision.value = config.value.revision
                        },
                      },
                      [h(IconRefreshOutlineRegular, { size: 12 }), props.t('reset-all')],
                    ),
                    modifiedCount.value > 0
                      ? h('span', { class: css.modifiedCount }, props.t('modified-count', { count: modifiedCount.value }))
                      : null,
                  ]),
                ],
              ),
          },
        ),
        h(
          Modal,
          {
            open: open && resetRevision.value !== null,
            title: props.t('reset-title'),
            description: props.t('reset-description'),
            closeLabel: props.t('close-confirmation'),
            onClose: () => {
              if (!busy.value) resetRevision.value = null
            },
          },
          {
            footer: () => [
              h(
                Button,
                {
                  'data-modal-autofocus': true,
                  disabled: busy.value,
                  onClick: () => {
                    resetRevision.value = null
                  },
                },
                { default: () => props.t('cancel') },
              ),
              h(
                Button,
                {
                  variant: 'primary',
                  disabled: busy.value || config.value.status !== 'ready',
                  onClick: () => {
                    void resetAll()
                  },
                },
                { default: () => props.t('reset') },
              ),
            ],
          },
        ),
        toast.value !== null
          ? h(Toast, {
              key: toast.value.seq,
              text: toast.value.text,
              onDone: dismissToast,
              icon: h(ShortcutIcon, {
                kind: toast.value.error ? 'error' : 'success',
                className: (toast.value.error ? css.toastError : css.toastSuccess) ?? '',
              }),
            })
          : null,
      ])
    }
  },
})
