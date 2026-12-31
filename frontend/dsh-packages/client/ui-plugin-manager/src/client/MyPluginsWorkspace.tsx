/** Local grouped navigation for installed plugins, built-in settings, and experimental extensions. */
import {
  computed,
  defineComponent,
  h,
  onBeforeUnmount,
  ref,
  shallowRef,
  useId,
  watch,
  type VNodeChild,
} from 'vue'
import {
  IconChevronRightOutlineRegular,
  IconCloseFillRegular,
  IconPlusOutlineRegular,
  IconSearchOutlineRegular,
  Menu,
  PluginArtworkDefault,
  PluginArtworkLoop,
  PluginArtworkSearch,
  PluginArtworkSubagent,
  PluginArtworkTerminal,
  Switch,
  Tooltip,
  type IconProps,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import { TextSearchIndex } from '@deepseek-ai/dsh-util-text-search'
import { MINE_SIDEBAR_MAX, MINE_SIDEBAR_MIN } from './navigation-store.ts'
import type { PluginSectionToggle } from './slot-contract.ts'
import type { Translate } from './presentation.ts'
import css from './MyPluginsWorkspace.module.css'
import pageCss from './PluginManagerPage.module.css'

const BUILTIN_ARTWORK = new Map<string, (props: IconProps) => VNodeChild>([
  ['shell', iconProps => h(PluginArtworkTerminal, { ...(iconProps as Record<string, unknown>) })],
  ['agent-loop', iconProps => h(PluginArtworkLoop, { ...(iconProps as Record<string, unknown>) })],
  ['subagent', iconProps => h(PluginArtworkSubagent, { ...(iconProps as Record<string, unknown>) })],
  ['web-search', iconProps => h(PluginArtworkSearch, { ...(iconProps as Record<string, unknown>) })],
])

export interface MyPluginEntry {
  readonly id: string
  readonly label: string
  readonly packageName?: string
  readonly searchTitles?: readonly string[]
  readonly itemId?: string
  readonly enabled?: boolean
  readonly customToggle?: PluginSectionToggle | undefined
  readonly needsInstall?: boolean
  readonly status?: string
  readonly highlighted?: boolean
  readonly hasUpdate?: boolean
  readonly iconSrc?: string | undefined
  readonly iconKind?: string | undefined
}

const EntryArtwork = defineComponent(
  (props: { readonly entry: MyPluginEntry }) => {
    const settled = ref<{ readonly source: string; readonly status: 'ready' | 'failed' } | undefined>(undefined)
    const observeImage = (image: unknown) => {
      const source = props.entry.iconSrc
      if (image instanceof HTMLImageElement && image.complete && source) {
        const status = image.naturalWidth > 0 ? 'ready' : 'failed'
        if (settled.value?.source !== source || settled.value?.status !== status) {
          settled.value = { source, status }
        }
      }
    }

    return () => {
      const source = props.entry.iconSrc
      const failed = settled.value?.status === 'failed' && settled.value.source === source
      const loading = Boolean(source) && !failed && !(settled.value?.status === 'ready' && settled.value.source === source)
      const fallback =
        props.entry.iconKind === undefined ? undefined : BUILTIN_ARTWORK.get(props.entry.iconKind)

      return h(
        'span',
        {
          class: css.icon,
          'aria-hidden': 'true',
          'data-muted': props.entry.enabled === false || props.entry.needsInstall,
          'data-icon-loading': loading || undefined,
        },
        source && !failed
          ? [
              loading
                ? h('span', { class: `${css.iconSkeleton} ${pageCss.skeletonFill}`, 'data-plugin-icon-skeleton': '' })
                : null,
              h('img', {
                key: source,
                ref: observeImage,
                src: source,
                alt: '',
                width: 22,
                height: 22,
                onLoad: () => {
                  settled.value = { source, status: 'ready' }
                },
                onError: () => {
                  settled.value = { source, status: 'failed' }
                },
              }),
            ]
          : [fallback ? fallback({ size: 22 }) : h(PluginArtworkDefault, { size: 22 })],
      )
    }
  },
  { props: ['entry'] },
)

export interface MyPluginGroup {
  readonly id: string
  readonly label: string
  readonly entries: readonly MyPluginEntry[]
  readonly initiallyVisibleIds?: readonly string[]
  readonly initiallyVisibleCount?: number
  readonly pinEnabled?: boolean
  readonly headerAction?:
    | {
        readonly label: string
        readonly active?: boolean
        readonly onClick: () => void
        readonly items?: undefined
      }
    | {
        readonly label: string
        readonly items: readonly { readonly id: string; readonly label: string; readonly onSelect: () => void }[]
      }
  readonly keepWhenEmpty?: boolean
}

const GroupAction = defineComponent(
  (props: { readonly action: NonNullable<MyPluginGroup['headerAction']> }) => {
    const open = ref(false)
    const anchorRef = shallowRef<HTMLButtonElement | null>(null)
    const close = () => {
      open.value = false
    }
    const activate = () => {
      if (props.action.items === undefined) props.action.onClick()
      else open.value = !open.value
    }
    const select = (id: string) => {
      open.value = false
      props.action.items?.find(item => item.id === id)?.onSelect()
    }

    return () => {
      const anchor = h(
        Tooltip,
        { label: props.action.label, side: 'bottom', delayMs: 300, portal: true },
        {
          default: () =>
            h(
              'button',
              {
                ref: anchorRef,
                type: 'button',
                class: css.headerAction,
                'aria-label': props.action.label,
                'data-active': (props.action.items === undefined ? props.action.active : open.value) || undefined,
                'aria-haspopup': props.action.items === undefined ? undefined : 'menu',
                'aria-expanded': props.action.items === undefined ? undefined : open.value,
                onClick: activate,
              },
              [h(IconPlusOutlineRegular, { size: 13, 'aria-hidden': 'true' })],
            ),
        },
      )
      if (props.action.items === undefined) return anchor
      return [
        anchor,
        h(Menu, {
          open: open.value,
          anchorRef,
          items: [...props.action.items],
          onSelect: select,
          onClose: close,
          portal: true,
          autoFocus: true,
          align: 'end',
        }),
      ]
    }
  },
  { props: ['action'] },
)

const NavigationSkeleton = defineComponent(
  (props: { readonly label: string; readonly announce: boolean }) => {
    return () =>
      h(
        'div',
        {
          class: css.skeleton,
          ...(props.announce ? { role: 'status', 'aria-label': props.label } : { 'aria-hidden': 'true' }),
        },
        [4, 4].map((count, group) =>
          h('section', { key: group, class: css.group, 'aria-hidden': 'true' }, [
            h('div', { class: `${css.groupHeader} ${css.skeletonHeading}` }, [
              h('span', { class: pageCss.skeletonFill }),
            ]),
            h(
              'div',
              { class: css.entries },
              Array.from({ length: count }, (_, row) =>
                h('div', { key: row, class: css.entry }, [
                  h('span', { class: css.icon }, [
                    h('span', { class: `${css.iconSkeleton} ${pageCss.skeletonFill}` }),
                  ]),
                  h('span', { class: `${css.skeletonLabel} ${pageCss.skeletonFill}` }),
                ]),
              ),
            ),
          ]),
        ),
      )
  },
  { props: ['label', 'announce'] },
)

function collapsedEntries(group: MyPluginGroup, selected: string | undefined): readonly MyPluginEntry[] {
  const { entries, initiallyVisibleIds, initiallyVisibleCount, pinEnabled } = group
  const selectedEntry = entries.find(entry => entry.id === selected)
  if (initiallyVisibleIds !== undefined) {
    const initial = entries.filter(entry => initiallyVisibleIds.includes(entry.id))
    const pinned = selectedEntry && !initial.includes(selectedEntry) ? [...initial, selectedEntry] : initial
    return entries.filter(entry => pinned.includes(entry))
  }
  if (initiallyVisibleCount === undefined) return entries
  if (!pinEnabled) {
    const initial = entries.slice(0, initiallyVisibleCount)
    if (!selectedEntry || initial.includes(selectedEntry)) return initial
    return [...initial.slice(0, Math.max(0, initiallyVisibleCount - 1)), selectedEntry]
  }
  let remainingSlots = Math.max(0, initiallyVisibleCount - entries.filter(entry => entry.enabled === true).length)
  const initial = entries.filter((entry) => {
    if (entry.enabled === true) return true
    if (remainingSlots > 0) {
      remainingSlots -= 1
      return true
    }
    return false
  })
  if (!selectedEntry || initial.includes(selectedEntry)) return initial
  const dropIndex = initial.findLastIndex(entry => entry.enabled !== true)
  const trimmed = dropIndex >= 0 ? initial.filter((_, index) => index !== dropIndex) : initial
  return [...trimmed, selectedEntry]
}

const SIDEBAR_KEY_STEP = 16

const SidebarResizeHandle = defineComponent(
  (props: {
    readonly width: number
    readonly label: string
    readonly onMeasureWidth: () => number
    readonly onResize: (nextWidth: number) => void
  }) => {
    let drag: {
      element: HTMLDivElement
      id: number
      startX: number
      startWidth: number
      latestX: number
      frame: number | null
    } | null = null

    const stop = () => {
      if (drag === null) return
      const state = drag
      drag = null
      if (state.frame !== null) cancelAnimationFrame(state.frame)
      if (state.element.hasPointerCapture(state.id)) state.element.releasePointerCapture(state.id)
    }

    onBeforeUnmount(stop)

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || drag !== null || !(event.currentTarget instanceof HTMLDivElement)) return
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      drag = {
        element: event.currentTarget,
        id: event.pointerId,
        startX: event.clientX,
        startWidth: props.onMeasureWidth(),
        latestX: event.clientX,
        frame: null,
      }
    }

    const handlePointerMove = (event: PointerEvent) => {
      if (drag === null || drag.id !== event.pointerId) return
      drag.latestX = event.clientX
      if (drag.frame !== null) return
      drag.frame = requestAnimationFrame(() => {
        if (drag === null) return
        drag.frame = null
        props.onResize(drag.startWidth + (drag.latestX - drag.startX))
      })
    }

    const handlePointerUp = (event: PointerEvent) => {
      if (drag === null || drag.id !== event.pointerId) return
      if (event.clientX !== drag.startX) props.onResize(drag.startWidth + (event.clientX - drag.startX))
      stop()
    }

    const handlePointerCancel = (event: PointerEvent) => {
      if (drag?.id === event.pointerId) stop()
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const targets: Record<string, number> = {
        ArrowLeft: props.width - SIDEBAR_KEY_STEP,
        ArrowRight: props.width + SIDEBAR_KEY_STEP,
        Home: MINE_SIDEBAR_MIN,
        End: MINE_SIDEBAR_MAX,
      }
      const next = targets[event.key]
      if (next === undefined) return
      event.preventDefault()
      props.onResize(next)
    }

    return () =>
      h('div', {
        class: css.resizeHandle,
        role: 'separator',
        tabindex: 0,
        'aria-orientation': 'vertical',
        'aria-label': props.label,
        'aria-valuemin': MINE_SIDEBAR_MIN,
        'aria-valuemax': MINE_SIDEBAR_MAX,
        'aria-valuenow': props.width,
        onPointerdown: handlePointerDown,
        onPointermove: handlePointerMove,
        onPointerup: handlePointerUp,
        onPointercancel: handlePointerCancel,
        onLostpointercapture: handlePointerCancel,
        onKeydown: handleKeyDown,
      })
  },
  { props: ['width', 'label', 'onMeasureWidth', 'onResize'] },
)

export const MyPluginsWorkspace = defineComponent(
  (props: {
    readonly compact: boolean
    readonly hidden: boolean
    readonly loading: boolean
    readonly announceLoading?: boolean
    readonly notices?: VNodeChild
    readonly groups: readonly MyPluginGroup[]
    readonly selected: string | undefined
    readonly onSelect: (id: string) => void
    readonly t: Translate
    readonly expandedGroups?: ReadonlySet<string>
    readonly onToggleGroup?: (groupId: string) => void
    readonly initialScrollTop?: number
    readonly onScrollTopChange?: (scrollTop: number) => void
    readonly sidebarWidth?: number | null
    readonly onResizeSidebar?: (width: number) => void
  }) => {
    const localExpandedGroups = shallowRef<ReadonlySet<string>>(new Set())
    const expandedGroups = computed(() => props.expandedGroups ?? localExpandedGroups.value)
    const query = ref('')
    const shellRef = shallowRef<HTMLDivElement | null>(null)
    const navigationRef = shallowRef<HTMLDivElement | null>(null)
    const currentWidth = computed(() => props.sidebarWidth ?? MINE_SIDEBAR_MIN)
    const measureWidth = (): number => {
      const measured = shellRef.value?.getBoundingClientRect().width ?? 0
      return measured > 0 ? measured : currentWidth.value
    }

    let scrollTop = props.initialScrollTop ?? 0
    let scrollRestored = false
    watch(
      [() => props.loading, () => props.initialScrollTop, navigationRef],
      ([loading, initial, el]) => {
        if (loading || scrollRestored || !el) return
        scrollRestored = true
        if ((initial ?? 0) > 0) el.scrollTop = initial ?? 0
      },
      { immediate: true, flush: 'post' },
    )
    onBeforeUnmount(() => {
      props.onScrollTopChange?.(scrollTop)
    })

    const groupIndexes = computed(() =>
      props.groups.map(group => ({
        group,
        index: new TextSearchIndex(group.entries, entry => ({
          fuzzy: [entry.label, entry.packageName, ...(entry.searchTitles ?? [])],
        })),
      })),
    )

    const navigationId = useId()
    const barsVisible = ref(false)
    let lingerTimer: ReturnType<typeof setTimeout> | undefined
    onBeforeUnmount(() => {
      clearTimeout(lingerTimer)
    })

    return () => {
      const announceLoading = props.announceLoading ?? true
      const trimmedQuery = query.value.trim()
      const searching = trimmedQuery.length > 0
      const visibleGroups = groupIndexes.value
        .map(({ group, index }) => ({
          ...group,
          entries: searching ? index.search(trimmedQuery) : group.entries,
        }))
        .filter(group => group.entries.length > 0 || (!searching && group.keepWhenEmpty === true))

      return h(
        'div',
        {
          ref: shellRef,
          class: css.navigationShell,
          hidden: props.hidden,
          'data-mobile': props.compact || undefined,
          onPointerenter: (event: PointerEvent) => {
            if (event.pointerType === 'touch') return
            clearTimeout(lingerTimer)
            barsVisible.value = true
          },
          onPointerleave: (event: PointerEvent) => {
            if (event.pointerType === 'touch') return
            clearTimeout(lingerTimer)
            lingerTimer = setTimeout(() => {
              barsVisible.value = false
            }, 2000)
          },
        },
        [
          h(
            'nav',
            {
              class: css.navigation,
              hidden: props.hidden,
              'data-mobile': props.compact || undefined,
              'aria-label': props.t('mineNavigation'),
              'aria-busy': props.loading,
            },
            [
              h('div', { class: css.searchHeader }, [
                h('div', { class: css.searchField }, [
                  h('span', { class: css.searchLeading, 'aria-hidden': 'true' }, [
                    h(IconSearchOutlineRegular, { size: 11 }),
                  ]),
                  h('input', {
                    class: css.searchInput,
                    type: 'text',
                    role: 'searchbox',
                    value: query.value,
                    disabled: props.loading,
                    placeholder: props.t('mineSearchNames'),
                    'aria-label': props.t('mineSearchNames'),
                    onInput: (event: Event) => {
                      query.value = (event.target as HTMLInputElement).value
                    },
                    onKeydown: (event: KeyboardEvent) => {
                      if (event.key === 'Escape') {
                        event.preventDefault()
                        query.value = ''
                      }
                    },
                  }),
                  query.value.length > 0
                    ? h(
                        'button',
                        {
                          type: 'button',
                          class: css.searchClear,
                          disabled: props.loading,
                          'aria-label': props.t('mineSearchClear'),
                          onMousedown: (event: MouseEvent) => {
                            event.preventDefault()
                          },
                          onClick: () => {
                            query.value = ''
                          },
                        },
                        [h(IconCloseFillRegular, { size: 12, 'aria-hidden': 'true' })],
                      )
                    : null,
                ]),
              ]),
              h(
                'div',
                {
                  ref: navigationRef,
                  class: css.scrollList,
                  'data-plugin-scroll-list': '',
                  'data-quiet-bars': !barsVisible.value || undefined,
                  onScroll: (event: Event) => {
                    scrollTop = (event.currentTarget as HTMLDivElement).scrollTop
                  },
                },
                [
                  props.loading ? h(NavigationSkeleton, { label: props.t('loading'), announce: announceLoading }) : null,
                  !props.loading && searching && visibleGroups.length === 0
                    ? h('p', { class: css.searchEmpty, role: 'status' }, props.t('mineSearchEmpty'))
                    : null,
                  !props.loading
                    ? visibleGroups.map((group) => {
                        const expanded = searching || expandedGroups.value.has(group.id)
                        const primary = collapsedEntries(group, props.selected)
                        const remaining = searching ? 0 : group.entries.length - primary.length
                        const entries = expanded ? group.entries : primary
                        const listId = `${navigationId}-${group.id}`
                        return h('section', { class: css.group, key: group.id, 'data-mine-group': group.id }, [
                          h('div', { class: css.groupHeader }, [
                            h('h2', { class: css.heading }, group.label),
                            group.headerAction ? h(GroupAction, { action: group.headerAction }) : null,
                          ]),
                          h(
                            'div',
                            { class: css.entries, id: listId },
                            entries.map(entry =>
                              h(
                                'div',
                                {
                                  key: entry.id,
                                  class: css.entryRow,
                                  'data-enabled': entry.enabled,
                                  'data-selected': props.selected === entry.id || undefined,
                                  'data-plugin-highlight': entry.highlighted || undefined,
                                  ...(entry.packageName === undefined ? {} : { 'data-plugin-package': entry.packageName }),
                                  ...(entry.status === undefined ? {} : { 'data-plugin-status': entry.status }),
                                  ...(entry.itemId === undefined ? {} : { 'data-plugin-item': entry.itemId }),
                                },
                                [
                                  h(
                                    'button',
                                    {
                                      type: 'button',
                                      class: css.entry,
                                      'aria-label': entry.label,
                                      'aria-current': props.selected === entry.id ? 'page' : undefined,
                                      onClick: () => {
                                        props.onSelect(entry.id)
                                      },
                                    },
                                    [
                                      h(EntryArtwork, { entry }),
                                      h('span', { class: css.entryTitle }, [h('span', { class: css.label }, entry.label)]),
                                      entry.hasUpdate
                                        ? h('span', {
                                            class: css.updateDot,
                                            role: 'img',
                                            'aria-label': props.t('statusUpdateAvailable'),
                                          })
                                        : null,
                                      props.compact ? h(IconChevronRightOutlineRegular, { size: 16, 'aria-hidden': 'true' }) : null,
                                    ],
                                  ),
                                  entry.customToggle ? h(Switch, entry.customToggle) : null,
                                ],
                              ),
                            ),
                          ),
                          remaining > 0
                            ? h(
                                'button',
                                {
                                  type: 'button',
                                  class: css.expand,
                                  'aria-expanded': expanded,
                                  'aria-controls': listId,
                                  onClick: () => {
                                    if (props.onToggleGroup !== undefined) {
                                      props.onToggleGroup(group.id)
                                      return
                                    }
                                    const next = new Set(localExpandedGroups.value)
                                    if (next.has(group.id)) next.delete(group.id)
                                    else next.add(group.id)
                                    localExpandedGroups.value = next
                                  },
                                },
                                props.t(expanded ? 'mineCollapse' : 'mineExpandMore', { count: String(remaining) }),
                              )
                            : null,
                        ])
                      })
                    : null,
                  props.notices,
                ],
              ),
            ],
          ),
          !props.compact && props.onResizeSidebar !== undefined
            ? h(SidebarResizeHandle, {
                width: currentWidth.value,
                label: props.t('mineResizeSidebar'),
                onMeasureWidth: measureWidth,
                onResize: props.onResizeSidebar,
              })
            : null,
        ],
      )
    }
  },
  {
    props: [
      'compact',
      'hidden',
      'loading',
      'announceLoading',
      'notices',
      'groups',
      'selected',
      'onSelect',
      't',
      'expandedGroups',
      'onToggleGroup',
      'initialScrollTop',
      'onScrollTopChange',
      'sidebarWidth',
      'onResizeSidebar',
    ],
  },
)
