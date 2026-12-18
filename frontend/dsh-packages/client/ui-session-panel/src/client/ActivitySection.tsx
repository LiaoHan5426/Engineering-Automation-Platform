import { computed, defineComponent, Fragment, h, shallowRef, watch, type PropType, type VNodeChild } from 'vue'
import {
  HoverCard,
  HoverCardGroup,
  IconChevronDownOutlineRegular,
  IconChevronUpOutlineRegular,
  IconRightUpOutlineRegular,
  IconStopFillRegular,
  relativeTime,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ContextMenuBindings } from '@deepseek-ai/dsh-client-ui-context-menu-vue/client'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionPanelActivityItem, SessionPanelActivityItemStatus } from './activities.ts'
import { ActivityStatusIcon } from './ActivityStatusIcon.tsx'
import type { NS, SessionPanelKey } from './locales.ts'
import { PanelDetails, type PanelDetailsRenderProps } from './PanelDetails.tsx'
import type { PanelDetailsFact, SessionPanelProps } from './slots.ts'
import css from './ActivitySection.module.css'

const FOLD_LIMIT = 4
const MIN_FOLD_HIDDEN = 2
const STOP_ARM_TOUCH_MS = 4_000
const STOP_FAILED_MS = 4_000
const RELATIVE_TICK_MS = 30_000

type StopState = 'idle' | 'armed' | 'failed'

interface StopControllerState {
  readonly phase?: { readonly id: string; readonly state: Exclude<StopState, 'idle'> } | undefined
  readonly stopping: ReadonlyMap<string, number>
}

const ACTIVE_TIER: Record<SessionPanelActivityItemStatus, number> = {
  attention: 0,
  running: 1,
  waiting: 2,
  done: 3,
  failed: 3,
  canceled: 3,
  inactive: 3,
}

const STATUS_LABEL_KEY: Record<SessionPanelActivityItemStatus, SessionPanelKey> = {
  running: 'activity.status.running',
  attention: 'activity.status.attention',
  waiting: 'activity.status.waiting',
  done: 'activity.status.done',
  failed: 'activity.status.failed',
  canceled: 'activity.status.canceled',
  inactive: 'activity.status.inactive',
}

function isActiveStatus(status: SessionPanelActivityItemStatus): boolean {
  return status === 'attention' || status === 'running' || status === 'waiting'
}

function hasStoppedTime(status: SessionPanelActivityItemStatus): boolean {
  return status === 'done' || status === 'failed' || status === 'canceled'
}

function isStoppable(item: SessionPanelActivityItem): boolean {
  return item.onStop !== undefined && isActiveStatus(item.status)
}

function compareByLatest(left: SessionPanelActivityItem, right: SessionPanelActivityItem): number {
  const leftAt = typeof left.time === 'number' ? left.time : undefined
  const rightAt = typeof right.time === 'number' ? right.time : undefined
  if (leftAt === rightAt) return 0
  if (leftAt === undefined) return 1
  if (rightAt === undefined) return -1
  return rightAt - leftAt
}

function compareActive(left: SessionPanelActivityItem, right: SessionPanelActivityItem): number {
  const leftTier = ACTIVE_TIER[left.status]
  const rightTier = ACTIVE_TIER[right.status]
  if (leftTier !== rightTier) return leftTier - rightTier
  return compareByLatest(left, right)
}

export function groupActivityItems(items: readonly SessionPanelActivityItem[]): {
  readonly ongoing: readonly SessionPanelActivityItem[]
  readonly settled: readonly SessionPanelActivityItem[]
} {
  const ongoing: SessionPanelActivityItem[] = []
  const settled: SessionPanelActivityItem[] = []
  for (const item of items) {
    if (isActiveStatus(item.status)) ongoing.push(item)
    else settled.push(item)
  }
  ongoing.sort(compareActive)
  settled.sort(compareByLatest)
  return { ongoing, settled }
}

function effectiveItemWeight(item: SessionPanelActivityItem): number {
  return item.weight ?? 1
}

export function selectAutoCollapsedSections(
  sections: readonly { readonly id: string; readonly items: readonly SessionPanelActivityItem[] }[],
  maxVisible = 10,
): ReadonlySet<string> {
  let visible = 0
  const candidates: { readonly id: string; readonly index: number; readonly weight: number; readonly hidden: number }[] = []
  for (let index = 0; index < sections.length; index += 1) {
    const section = sections[index] as { readonly id: string; readonly items: readonly SessionPanelActivityItem[] }
    visible += section.items.length
    const { ongoing, settled } = groupActivityItems(section.items)
    const defaultShown = Math.min(ongoing.length, FOLD_LIMIT)
    const hiddenCount = section.items.length - defaultShown
    if (hiddenCount < MIN_FOLD_HIDDEN) continue
    let weight = 0
    for (let i = defaultShown; i < ongoing.length; i += 1) weight += effectiveItemWeight(ongoing[i] as SessionPanelActivityItem)
    for (const item of settled) weight += effectiveItemWeight(item)
    candidates.push({ id: section.id, index, weight, hidden: hiddenCount })
  }
  const collapsed = new Set<string>()
  if (visible <= maxVisible) return collapsed
  candidates.sort((left, right) => left.weight - right.weight || right.index - left.index)
  for (const candidate of candidates) {
    if (visible <= maxVisible) break
    collapsed.add(candidate.id)
    visible -= candidate.hidden
  }
  return collapsed
}

export function formatActivityDuration(ms: number, t: TranslateNS<typeof NS>): string {
  const totalSeconds = Math.floor(Math.max(0, ms) / 1_000)
  const seconds = totalSeconds % 60
  const totalMinutes = Math.floor(totalSeconds / 60)
  const minutes = totalMinutes % 60
  const totalHours = Math.floor(totalMinutes / 60)
  const hours = totalHours % 24
  const days = Math.floor(totalHours / 24)
  if (days > 0) return t('activity.duration.days', { days, hours })
  if (totalHours > 0) return t('activity.duration.hours', { hours: totalHours, minutes })
  if (totalMinutes > 0) return t('activity.duration.minutes', { minutes: totalMinutes, seconds })
  return t('activity.duration.seconds', { seconds })
}

export function formatActivityRelativeTime(at: number, now: number, t: TranslateNS<typeof NS>): string {
  const { unit, n } = relativeTime(at, now)
  if (unit === 'now') return t('activity.relative.now')
  if (unit === 'minutes') return t('activity.relative.minutes', { n })
  if (unit === 'hours') return t('activity.relative.hours', { n })
  if (unit === 'days') return t('activity.relative.days', { n })
  if (unit === 'months') return t('activity.relative.months', { n })
  return t('activity.relative.years', { n })
}

export function formatActivityTokens(tokens: number, t: TranslateNS<typeof NS>): string {
  const value = Math.max(0, Math.round(tokens))
  const scaled = (next: number): string => (next >= 100 ? String(Math.round(next)) : String(Math.round(next * 10) / 10))
  let compact: string
  if (value < 1_000) compact = String(value)
  else if (value < 1_000_000) compact = t('activity.tokens.thousand', { value: scaled(value / 1_000) })
  else compact = t('activity.tokens.million', { value: scaled(value / 1_000_000) })
  return t('activity.tokens.total', { value: compact })
}

function rowTimeOf(
  status: SessionPanelActivityItemStatus,
  time: number | string | null | undefined,
  now: number,
  t: TranslateNS<typeof NS>,
): string | undefined {
  if (typeof time === 'string') return time
  if (time == null) return undefined
  if (status === 'running') return formatActivityDuration(Math.max(0, now - time), t)
  if (hasStoppedTime(status)) return formatActivityRelativeTime(time, now, t)
  return undefined
}

function stopTitleOf(state: StopState | undefined, t: TranslateNS<typeof NS>): string {
  if (state === 'armed') return t('activity.stop.confirm')
  if (state === 'failed') return t('activity.stop.failed')
  return t('activity.stop')
}

function stopAriaOf(state: StopState | undefined, title: string, label: string, t: TranslateNS<typeof NS>): string {
  if (state === 'armed' || state === 'failed') return title
  return t('activity.stop.aria', { label })
}

function stopClassNameOf(state: StopState): string {
  if (state === 'armed') return `${css.stop} ${css.stopArmed}`
  if (state === 'failed') return `${css.stop} ${css.stopFailed}`
  return css.stop as string
}

function buildHoverDetails(
  item: SessionPanelActivityItem,
  statusIcon: VNodeChild,
  statusLabel: string,
  rowTime: string | undefined,
  t: TranslateNS<typeof NS>,
): PanelDetailsRenderProps {
  const details = item.details
  const facts: PanelDetailsFact[] = []
  if (details?.usage?.tokens !== undefined) facts.push({ kind: 'tokens', label: formatActivityTokens(details.usage.tokens, t) })
  if (!isActiveStatus(item.status) && details?.usage?.durationMs !== undefined) {
    facts.push({ kind: 'duration', label: formatActivityDuration(details.usage.durationMs, t) })
  }
  return {
    title: details?.title === null ? undefined : (details?.title ?? item.text),
    status: { label: statusLabel, time: rowTime === statusLabel ? undefined : rowTime },
    statusIcon,
    lines: details?.description,
    facts: facts.length > 0 ? facts : undefined,
  }
}

const ActivityItemRow = defineComponent({
  name: 'ActivityItemRow',
  inheritAttrs: false,
  props: {
    activityId: { type: String, required: true },
    item: { type: Object as PropType<SessionPanelActivityItem>, required: true },
    expanded: { type: Boolean, required: true },
    stopping: { type: Boolean, required: true },
    now: { type: Number, required: true },
    canHover: { type: Boolean, required: true },
    dismissOverlay: { type: Function as PropType<() => void>, required: true },
    onToggleExpand: { type: Function as PropType<(id: string) => void>, required: true },
    onDisarmStop: { type: Function as PropType<(id: string) => void>, required: true },
    stop: Object as PropType<{ readonly state: StopState; readonly onPress: () => void }>,
    getTriggerProps: { type: Function as PropType<ContextMenuBindings['getTriggerProps']>, required: true },
    renderSlot: { type: Function as PropType<SessionPanelProps['renderSlot']>, required: true },
    t: { type: Function as PropType<TranslateNS<typeof NS>>, required: true },
  },
  setup(props) {
    const stopButtonRef = shallowRef<HTMLButtonElement | null>(null)
    const onStopButton = shallowRef(false)
    const onActions = shallowRef(false)

    const handleBodyClick = (): void => {
      const action = props.item.action
      if (action?.kind === 'goto') {
        action.onClick()
        props.dismissOverlay()
      } else {
        props.onToggleExpand(props.item.id)
      }
    }

    const handleRowPointerLeave = (event: PointerEvent): void => {
      if (props.canHover && event.pointerType !== 'touch') {
        props.onDisarmStop(props.item.id)
        if (stopButtonRef.value !== null && document.activeElement === stopButtonRef.value) {
          stopButtonRef.value.blur()
        }
      }
    }

    return () => {
      const { activityId, item, expanded, stopping, now, canHover, stop, getTriggerProps, renderSlot, t } = props
      const rowTime = rowTimeOf(item.status, item.time, now, t)
      const trailingTime = stopping ? t('activity.stop.stopping') : rowTime
      const statusLabel = stopping
        ? t('activity.stop.stopping')
        : (item.details?.statusText ?? t(STATUS_LABEL_KEY[item.status]))
      const action = item.action
      const isExpand = action?.kind === 'expand'
      const isGoto = action?.kind === 'goto'
      const interactive = isExpand || isGoto

      const statusNode =
        item.icon === undefined
          ? renderSlot(
              'conversation.session.panel.activity.item.status',
              { itemId: item.id, status: item.status },
              { entryKey: activityId, fallback: h(ActivityStatusIcon, { status: item.status }) },
            )
          : h('img', {
              class: css.itemIcon,
              src: item.icon,
              alt: '',
              'aria-hidden': 'true',
              width: 16,
              height: 16,
              draggable: false,
              'data-activity-item-icon': '',
            })

      const bodyContent = h(Fragment, null, [
        h('span', { class: css.statusSlot, role: 'img', 'aria-label': statusLabel, 'data-activity-status-slot': '' }, [statusNode]),
        h('span', { class: css.text, 'data-activity-text': '' }, [item.text]),
        trailingTime !== undefined ? h('span', { class: css.time, 'data-activity-time': '' }, [trailingTime]) : null,
      ])

      const stopTitle = stopTitleOf(stop?.state, t)
      const stopAria = stopAriaOf(stop?.state, stopTitle, item.text, t)
      const stopActive = stop !== undefined && stop.state !== 'idle'
      let stopContent: VNodeChild = h(IconStopFillRegular, { size: 12 })
      if (stop?.state === 'armed') stopContent = h('span', { class: css.stopLabel }, [t('activity.stop')])
      else if (stop?.state === 'failed') stopContent = h('span', { class: css.stopLabel }, [t('activity.stop.failed')])

      const menuTriggerProps = getTriggerProps(item.contextMenu)
      const bodyElement = interactive
        ? h(
            'button',
            {
              ...menuTriggerProps,
              type: 'button',
              class: css.rowBody,
              'aria-expanded': isExpand ? expanded : undefined,
              onClick: handleBodyClick,
            },
            [bodyContent],
          )
        : h('span', { class: css.rowBody }, [bodyContent])

      const gotoArrow = isGoto
        ? h('span', { class: css.gotoIcon, 'aria-hidden': 'true', 'data-activity-action': 'goto' }, [h(IconRightUpOutlineRegular, { size: 14 })])
        : undefined
      const actions = h(
        'span',
        {
          class: css.actions,
          'data-activity-actions': '',
          onPointerenter: () => {
            onActions.value = true
          },
          onPointerleave: () => {
            onActions.value = false
          },
        },
        [
          renderSlot(
            'conversation.session.panel.activity.item.actions',
            { itemId: item.id, status: item.status, dismissOverlay: props.dismissOverlay },
            { entryKey: activityId, fallback: gotoArrow },
          ),
        ],
      )

      const rowLine = h(
        'div',
        {
          ...(interactive ? {} : menuTriggerProps),
          class: interactive ? `${css.rowLine} ${css.rowInteractive}` : css.rowLine,
          'data-activity-row': item.id,
          'data-activity-status': item.status,
          'data-activity-stopping': stopping ? 'true' : undefined,
          'data-expanded': isExpand ? String(expanded) : undefined,
          'data-stop-capable': stop === undefined ? undefined : 'true',
          'data-stop-active': stopActive ? 'true' : undefined,
          onPointerleave: handleRowPointerLeave,
        },
        [
          bodyElement,
          stop !== undefined
            ? h(
                Tooltip,
                { label: stopTitle, side: 'bottom', align: 'end', delayMs: 500, portal: true },
                {
                  default: () =>
                    h(
                      'button',
                      {
                        ref: stopButtonRef,
                        type: 'button',
                        class: stopClassNameOf(stop.state),
                        'data-stop-state': stop.state,
                        'aria-label': stopAria,
                        onPointerenter: () => {
                          onStopButton.value = true
                        },
                        onPointerleave: () => {
                          onStopButton.value = false
                        },
                        onBlur: () => {
                          if (canHover) props.onDisarmStop(item.id)
                        },
                        onClick: () => {
                          if (stop.state === 'armed') onStopButton.value = false
                          stop.onPress()
                        },
                      },
                      [stopContent],
                    ),
                },
              )
            : null,
          actions,
          isExpand
            ? h('span', { class: css.chevron, 'aria-hidden': 'true', 'data-activity-action': 'expand' }, [
                h(IconChevronDownOutlineRegular, { size: 14, className: expanded ? css.chevronOpen : undefined }),
              ])
            : null,
        ],
      )

      const hoverDetails = buildHoverDetails(item, statusNode, statusLabel, rowTime, t)
      const hoverBody = renderSlot('conversation.session.panel.activity.item.details', { itemId: item.id }, { entryKey: activityId })

      return h('li', { class: css.item, 'data-activity-item': item.id }, [
        h(
          HoverCard,
          {
            grouped: true,
            side: 'start',
            gap: 16,
            surface: 'theme',
            disabled: expanded || onActions.value || (onStopButton.value && stop !== undefined),
          },
          {
            anchor: () => rowLine,
            default: () => h(PanelDetails, { ...hoverDetails, body: hoverBody }),
          },
        ),
        isExpand && expanded
          ? h('div', { class: css.content, 'data-activity-content': item.id }, [
              renderSlot('conversation.session.panel.activity.item.content', { itemId: item.id }, { entryKey: activityId }),
            ])
          : null,
      ])
    }
  },
})

export interface ActivitySectionProps {
  readonly activityId: string
  readonly sectionTitle: string
  readonly items: readonly SessionPanelActivityItem[]
  readonly dismissOverlay: () => void
  readonly canHover?: boolean | undefined
  readonly fold?: boolean | undefined
  readonly expanded?: boolean | undefined
  readonly onExpandedChange?: ((activityId: string, expanded: boolean) => void) | undefined
  readonly renderSlot: SessionPanelProps['renderSlot']
  readonly useContextMenu: SessionPanelProps['useContextMenu']
  readonly t: TranslateNS<typeof NS>
}

export const ActivitySection = defineComponent({
  name: 'ActivitySection',
  inheritAttrs: false,
  props: {
    activityId: { type: String, required: true },
    sectionTitle: { type: String, required: true },
    items: { type: Array as PropType<readonly SessionPanelActivityItem[]>, required: true },
    dismissOverlay: { type: Function as PropType<() => void>, required: true },
    canHover: { type: Boolean, default: true },
    fold: { type: Boolean, default: true },
    expanded: { type: Boolean, default: undefined },
    onExpandedChange: Function as PropType<(activityId: string, expanded: boolean) => void>,
    renderSlot: { type: Function as PropType<SessionPanelProps['renderSlot']>, required: true },
    useContextMenu: { type: Function as PropType<SessionPanelProps['useContextMenu']>, required: true },
    t: { type: Function as PropType<TranslateNS<typeof NS>>, required: true },
  },
  setup(props) {
    const contextMenu = computed(() => props.useContextMenu())
    const expandedId = shallowRef<string | undefined>(undefined)
    const localExpanded = shallowRef(false)
    let stopSeq = 0
    const stopState = shallowRef<StopControllerState>({ stopping: new Map() })
    const now = shallowRef(Date.now())

    const isExpanded = computed(() => props.expanded ?? localExpanded.value)
    const toggleFold = (): void => {
      const next = !isExpanded.value
      if (props.onExpandedChange !== undefined) props.onExpandedChange(props.activityId, next)
      else localExpanded.value = next
    }

    const grouped = computed(() => groupActivityItems(props.items))
    const ordered = computed(() => [...grouped.value.ongoing, ...grouped.value.settled])
    const defaultShown = computed(() => Math.min(grouped.value.ongoing.length, FOLD_LIMIT))
    const hiddenCount = computed(() => ordered.value.length - defaultShown.value)
    const foldable = computed(() => props.fold && hiddenCount.value >= MIN_FOLD_HIDDEN)
    const shown = computed(() => (foldable.value && !isExpanded.value ? ordered.value.slice(0, defaultShown.value) : ordered.value))

    const tickMs = computed(() => {
      const hasLive = shown.value.some((item) => item.status === 'running' && typeof item.time === 'number')
      if (hasLive) return 1_000
      const hasRelative = shown.value.some((item) => hasStoppedTime(item.status) && typeof item.time === 'number')
      return hasRelative ? RELATIVE_TICK_MS : 0
    })

    watch(
      tickMs,
      (ms, _prev, onCleanup) => {
        if (ms === 0) return
        now.value = Date.now()
        const timer = setInterval(() => {
          now.value = Date.now()
        }, ms)
        onCleanup(() => {
          clearInterval(timer)
        })
      },
      { immediate: true },
    )

    watch(
      [() => props.canHover, () => stopState.value.phase],
      ([canHover, stopPhase], _prev, onCleanup) => {
        if (stopPhase === undefined) return
        if (stopPhase.state === 'armed' && canHover) return
        const delay = stopPhase.state === 'armed' ? STOP_ARM_TOUCH_MS : STOP_FAILED_MS
        const timer = setTimeout(() => {
          stopState.value = { ...stopState.value, phase: undefined }
        }, delay)
        onCleanup(() => {
          clearTimeout(timer)
        })
      },
      { immediate: true },
    )

    watch(
      () => props.items,
      (items) => {
        const stopPhase = stopState.value.phase
        const hasStalePhase = stopPhase !== undefined && !items.some((item) => item.id === stopPhase.id && isStoppable(item))
        let hasStaleStopping = false
        for (const id of stopState.value.stopping.keys()) {
          if (!items.some((item) => item.id === id && isActiveStatus(item.status))) {
            hasStaleStopping = true
            break
          }
        }
        if (hasStalePhase || hasStaleStopping) {
          const nextStopping = hasStaleStopping
            ? new Map([...stopState.value.stopping].filter(([id]) => items.some((item) => item.id === id && isActiveStatus(item.status))))
            : stopState.value.stopping
          stopState.value = {
            phase: hasStalePhase ? undefined : stopPhase,
            stopping: nextStopping,
          }
        }
      },
      { immediate: true },
    )

    const disarmStop = (id: string): void => {
      if (stopState.value.phase?.id === id && stopState.value.phase.state === 'armed') {
        stopState.value = { ...stopState.value, phase: undefined }
      }
    }

    const pressStop = (id: string, onStop: NonNullable<SessionPanelActivityItem['onStop']>): void => {
      const stopPhase = stopState.value.phase
      if (stopPhase?.id !== id || stopPhase.state !== 'armed') {
        stopState.value = { ...stopState.value, phase: { id, state: 'armed' } }
        return
      }
      let outcome: ReturnType<NonNullable<SessionPanelActivityItem['onStop']>>
      try {
        outcome = onStop()
      } catch {
        stopState.value = { ...stopState.value, phase: { id, state: 'failed' } }
        return
      }
      if (typeof outcome === 'object') {
        const token = ++stopSeq
        const nextStopping = new Map(stopState.value.stopping)
        nextStopping.set(id, token)
        stopState.value = { phase: undefined, stopping: nextStopping }
        const finish = (failed: boolean): void => {
          const cur = stopState.value
          if (cur.stopping.get(id) !== token) return
          const updated = new Map(cur.stopping)
          updated.delete(id)
          stopState.value = {
            phase: failed ? (cur.phase ?? { id, state: 'failed' }) : cur.phase,
            stopping: updated,
          }
        }
        void outcome.then(
          (result) => {
            finish(result === false)
          },
          () => {
            finish(true)
          },
        )
        return
      }
      stopState.value = { ...stopState.value, phase: outcome === false ? { id, state: 'failed' } : undefined }
    }

    const toggleExpand = (id: string): void => {
      expandedId.value = expandedId.value === id ? undefined : id
    }

    return () => {
      const foldLabel = isExpanded.value ? props.t('activity.fold.less') : props.t('activity.fold.more')
      return h('div', { 'data-session-panel-activities': props.activityId }, [
        h(HoverCardGroup, null, {
          default: () =>
            shown.value.length > 0
              ? h(
                  'ul',
                  { class: css.list },
                  shown.value.map((item) => {
                    const stopping = stopState.value.stopping.has(item.id)
                    let stopProp: { readonly state: StopState; readonly onPress: () => void } | undefined
                    if (!stopping && isStoppable(item)) {
                      const onStop = item.onStop as NonNullable<SessionPanelActivityItem['onStop']>
                      const state: StopState = stopState.value.phase?.id === item.id ? stopState.value.phase.state : 'idle'
                      stopProp = {
                        state,
                        onPress: () => {
                          pressStop(item.id, onStop)
                        },
                      }
                    }
                    return h(ActivityItemRow, {
                      key: item.id,
                      activityId: props.activityId,
                      item,
                      expanded: expandedId.value === item.id,
                      stopping,
                      now: now.value,
                      canHover: props.canHover,
                      dismissOverlay: props.dismissOverlay,
                      onToggleExpand: toggleExpand,
                      onDisarmStop: disarmStop,
                      ...(stopProp === undefined ? {} : { stop: stopProp }),
                      getTriggerProps: contextMenu.value.getTriggerProps,
                      renderSlot: props.renderSlot,
                      t: props.t,
                    })
                  }),
                )
              : null,
        }),
        foldable.value
          ? h('div', { class: css.foldRow }, [
              h(
                'button',
                {
                  type: 'button',
                  class: css.foldButton,
                  'data-activity-fold': '',
                  'aria-expanded': isExpanded.value,
                  'aria-label': props.t('activity.fold.name', { label: foldLabel, section: props.sectionTitle }),
                  onClick: toggleFold,
                },
                [
                  h('span', { class: css.foldIcon, 'aria-hidden': 'true' }, [
                    isExpanded.value ? h(IconChevronUpOutlineRegular, { size: 14 }) : h(IconChevronDownOutlineRegular, { size: 14 }),
                  ]),
                  h('span', [foldLabel]),
                ],
              ),
            ])
          : null,
      ])
    }
  },
})
