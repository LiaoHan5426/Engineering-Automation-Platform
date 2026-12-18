/** Floating Session panel in the Chat View's aside: unified roster of custom environment/context sections and live activity sections. */
import {
  defineComponent, Fragment, h, ref, shallowRef, watch, watchEffect,
} from 'vue'
import {
  IconChevronDownOutlineRegular, IconChevronRightOutlineRegular, IconDragHandleOutlineRegular,
  isBehindModal, observeComposition, useRowDragPreview,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {} from '@deepseek-ai/dsh-client-ui-responsive/client'
import type { SessionPanelActivityItem } from './activities.ts'
import { ActivitySection, selectAutoCollapsedSections } from './ActivitySection.tsx'
import { panelElementId, toggleElementId } from './element-ids.ts'
import { ENVIRONMENT_SECTION_ID } from './sections.ts'
import type { SessionPanelPresentation, SessionPanelProps, SessionPanelSectionOwnerProps } from './slots.ts'
import { presentationOf } from './visibility.ts'
import css from './SessionPanel.module.css'

const EMPTY_ITEMS: readonly SessionPanelActivityItem[] = []
const ACTIVITY_PANEL_FOLD_THRESHOLD = 10

interface DropTarget {
  readonly id: string
  readonly placement: 'before' | 'after'
}

function sectionHalf(event: DragEvent): DropTarget['placement'] {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  return event.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
}

function canReorder(handle: Element): boolean {
  const panel = handle.closest('[data-session-panel]')
  if (panel === null) return false
  let movable = 0
  for (const section of panel.querySelectorAll('[data-session-panel-section]')) {
    if (section.querySelector('[data-session-panel-grip]') !== null && getComputedStyle(section).display !== 'none') movable += 1
  }
  return movable >= 2
}

interface PanelMotion {
  readonly presentation: SessionPanelPresentation | 'hidden'
  readonly fits: boolean
  readonly phase?: 'enter' | 'exit'
  readonly leaving?: SessionPanelPresentation
}

function motionAfter(
  motion: PanelMotion, presentation: SessionPanelPresentation | 'hidden', fits: boolean, reducedMotion: boolean,
): PanelMotion {
  const before = motion.presentation
  if ((before === 'hidden') === (presentation === 'hidden')) return { ...motion, presentation, fits }
  if (motion.fits !== fits || reducedMotion) return { presentation, fits }
  return before === 'hidden' ? { presentation, fits, phase: 'enter' } : { presentation, fits, phase: 'exit', leaving: before }
}

/** Floating Session panel + dock probe. */
export const SessionPanel = defineComponent((props: SessionPanelProps) => {
  const probe = useIdFallback()
  const probeRefFn = props.createProbeRef(props.sessionId, probe)
  const fits = props.useProbes(probes => probes.get(probe) === true)
  const presentation = props.useVisibility(visibility => presentationOf(fits.value, visibility, props.sessionId))
  const docks = props.useVisibility(visibility => visibility.pinned)
  const sections = props.useSections(entries => entries)
  const itemsByActivity = props.useActivityItems(bySession => bySession.get(props.sessionId))
  const reducedMotion = props.useMediaQuery('(prefers-reduced-motion: reduce)')
  const canHover = props.useMediaQuery('(hover: hover)')
  const panelRef = shallowRef<HTMLElement | null>(null)
  const expandedSections = ref<Readonly<Record<string, boolean>>>({})
  const collapsedSections = ref<Readonly<Record<string, boolean>>>({})

  const setSectionExpanded = (id: string, next: boolean): void => {
    expandedSections.value = { ...expandedSections.value, [id]: next }
  }
  const toggleSectionCollapsed = (id: string): void => {
    collapsedSections.value = { ...collapsedSections.value, [id]: collapsedSections.value[id] !== true }
  }

  const dismissOverlay = () => {
    props.closeOverlay(props.sessionId)
  }

  const motion = shallowRef<PanelMotion>({ presentation: presentation.value, fits: fits.value })
  watchEffect(() => {
    const p = presentation.value
    const f = fits.value
    if (motion.value.presentation !== p || motion.value.fits !== f) {
      motion.value = motionAfter(motion.value, p, f, reducedMotion)
    }
  })

  watch(
    () => [props.sessionId, props.watchActivityItems] as const,
    ([sessionId, watchActivityItems], _prev, onCleanup) => {
      const stop = watchActivityItems(sessionId)
      onCleanup(stop)
    },
    { immediate: true },
  )

  watch(
    () => presentation.value === 'overlay',
    (open, _prev, onCleanup) => {
      if (!open) return
      const toggleId = toggleElementId(props.sessionId)
      const composition = observeComposition(document)
      const inside = (target: Node): boolean => panelRef.value?.contains(target) === true
        || document.getElementById(toggleId)?.contains(target) === true
        || (target as Partial<Element>).closest?.('[role="menu"]') != null
      const onPointerDown = (event: PointerEvent): void => {
        if (!inside(event.target as Node)) dismissOverlay()
      }
      const onKeyDown = (event: KeyboardEvent): void => {
        if (event.key !== 'Escape' || composition.guards(event) || event.defaultPrevented || isBehindModal(panelRef.value)) return
        event.preventDefault()
        const focused = panelRef.value?.contains(document.activeElement) === true
        dismissOverlay()
        if (focused) document.getElementById(toggleId)?.focus()
      }
      document.addEventListener('pointerdown', onPointerDown)
      document.addEventListener('keydown', onKeyDown)
      onCleanup(() => {
        document.removeEventListener('pointerdown', onPointerDown)
        document.removeEventListener('keydown', onKeyDown)
        composition.dispose()
      })
    },
    { immediate: true },
  )

  const focusInside = ref(false)
  watch(
    () => presentation.value === 'hidden',
    (hidden) => {
      if (!hidden || !focusInside.value) return
      focusInside.value = false
      document.getElementById(toggleElementId(props.sessionId))?.focus({ preventScroll: true })
    },
  )

  const preview = useRowDragPreview(css.dragPreview as string)
  const dragged = shallowRef<string>()
  const dropTarget = shallowRef<DropTarget>()
  const endDrag = (): void => {
    dragged.value = undefined
    dropTarget.value = undefined
  }
  const placementOver = (id: string, event: DragEvent): DropTarget['placement'] =>
    id === ENVIRONMENT_SECTION_ID ? 'after' : sectionHalf(event)

  const endMotion = (event: AnimationEvent): void => {
    if (event.target === event.currentTarget) {
      motion.value = { presentation: motion.value.presentation, fits: motion.value.fits }
    }
  }

  return () => {
    const rendered = presentation.value === 'hidden' && motion.value.leaving !== undefined
      ? motion.value.leaving
      : presentation.value
    const owner: SessionPanelSectionOwnerProps | undefined = rendered === 'hidden'
      ? undefined
      : { presentation: rendered, dismissOverlay }

    const activityEntries: { readonly id: string; readonly items: readonly SessionPanelActivityItem[] }[] = []
    let budgetItems = 0
    const byActivity = itemsByActivity.value
    for (const section of sections.value) {
      if (section.kind !== 'activity') continue
      if (collapsedSections.value[section.id] === true || expandedSections.value[section.id] === true) continue
      const items = byActivity?.get(section.id) ?? EMPTY_ITEMS
      if (items.length > 0) {
        activityEntries.push({ id: section.id, items })
        budgetItems += items.length
      }
    }
    const autoCollapsed = selectAutoCollapsedSections(activityEntries, ACTIVITY_PANEL_FOLD_THRESHOLD)

    return h(Fragment, null, [
      h('span', {
        ref: (el) => { probeRefFn(el as HTMLSpanElement | null) },
        class: css.dockProbe,
        'data-session-panel-probe': '',
        'data-session-panel-reserve': docks.value ? '' : undefined,
        'data-session-panel-moving': motion.value.phase === undefined ? undefined : '',
      }),
      owner !== undefined
        ? h('aside', {
            id: panelElementId(props.sessionId),
            class: css.panel,
            'aria-label': props.t('panel.name'),
            ref: (el) => { panelRef.value = el as HTMLElement | null },
            onFocusin: () => { focusInside.value = true },
            onFocusout: (event: FocusEvent) => {
              if (event.relatedTarget !== null && !(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node)) {
                focusInside.value = false
              }
            },
            onAnimationend: endMotion,
            'data-session-panel': owner.presentation,
            'data-session-panel-motion': motion.value.phase,
          }, sections.value.map((section) => {
            const titleId = `${panelElementId(props.sessionId)}-${section.id}`
            const items = section.kind === 'activity' ? (byActivity?.get(section.id) ?? EMPTY_ITEMS) : EMPTY_ITEMS
            if (section.kind === 'activity' && items.length === 0) return null
            const sectionCollapsed = collapsedSections.value[section.id] === true
            return h('section', {
              key: section.id,
              class: css.section,
              'aria-labelledby': titleId,
              'data-session-panel-section': section.id,
              'data-section-collapsed': sectionCollapsed ? '' : undefined,
              'data-dragging': dragged.value === section.id ? '' : undefined,
              'data-drop-target': dropTarget.value?.id === section.id ? dropTarget.value.placement : undefined,
              onDragover: (event: DragEvent) => {
                if (dragged.value === undefined) return
                event.preventDefault()
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
                const placement = placementOver(section.id, event)
                if (dragged.value === section.id) {
                  dropTarget.value = undefined
                } else if (dropTarget.value?.id !== section.id || dropTarget.value.placement !== placement) {
                  dropTarget.value = { id: section.id, placement }
                }
              },
              onDragleave: (event: DragEvent) => {
                const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
                const inside = event.clientX >= rect.left && event.clientX < rect.right && event.clientY >= rect.top && event.clientY < rect.bottom
                if (!inside && dropTarget.value?.id === section.id) dropTarget.value = undefined
              },
              onDrop: (event: DragEvent) => {
                if (dragged.value === undefined) return
                event.preventDefault()
                props.moveSection(dragged.value, section.id, placementOver(section.id, event))
                endDrag()
              },
            }, [
              h('div', { class: css.head }, [
                h('h2', { id: titleId, class: css.titleHeading }, [
                  h('button', {
                    type: 'button',
                    class: css.headToggle,
                    'data-section-collapse': '',
                    'aria-expanded': !sectionCollapsed,
                    onClick: () => { toggleSectionCollapsed(section.id) },
                  }, [h('span', { class: css.title }, section.label)]),
                ]),
                section.kind === 'activity'
                  ? h('span', { class: css.badges, 'data-activity-badges': '' }, [
                      h('span', { class: `${css.badge} ${css.badgeTotal}`, 'data-activity-badge': 'total' }, [
                        h('span', { 'aria-hidden': 'true' }, String(items.length)),
                        h('span', { class: css.srOnly }, props.t('activity.badge.total', { count: items.length })),
                      ]),
                    ])
                  : null,
                h('span', { class: css.headFoldIcon, 'aria-hidden': 'true', 'data-section-fold-icon': '' }, [
                  sectionCollapsed ? h(IconChevronRightOutlineRegular, { size: 14 }) : h(IconChevronDownOutlineRegular, { size: 14 }),
                ]),
                h('div', { class: css.actions }, [
                  props.renderSlot('conversation.session.panel.section.actions', {}, { entryKey: section.id }),
                ]),
                section.id !== ENVIRONMENT_SECTION_ID
                  ? h('span', {
                      class: css.grip,
                      'aria-hidden': 'true',
                      'data-session-panel-grip': '',
                      draggable: true,
                      onDragstart: (event: DragEvent) => {
                        if (!canReorder(event.currentTarget as Element)) {
                          event.preventDefault()
                          return
                        }
                        if (event.dataTransfer) {
                          event.dataTransfer.effectAllowed = 'move'
                          event.dataTransfer.setData('application/x-dsh-session-panel-section', section.id)
                        }
                        dragged.value = section.id
                        preview.start(event as never, (event.currentTarget as HTMLElement).parentElement as HTMLElement)
                      },
                      onDragend: () => {
                        if (preview.clear()) endDrag()
                      },
                    }, [h(IconDragHandleOutlineRegular, { size: 14 })])
                  : null,
              ]),
              h('div', { class: css.body, hidden: sectionCollapsed }, [
                section.kind === 'activity'
                  ? h(ActivitySection, {
                      activityId: section.id,
                      sectionTitle: section.label,
                      items,
                      dismissOverlay: owner.dismissOverlay,
                      canHover,
                      fold: autoCollapsed.has(section.id)
                        || (expandedSections.value[section.id] === true && budgetItems + items.length > ACTIVITY_PANEL_FOLD_THRESHOLD),
                      expanded: expandedSections.value[section.id] ?? false,
                      onExpandedChange: setSectionExpanded,
                      renderSlot: props.renderSlot,
                      useContextMenu: props.useContextMenu,
                      t: props.t,
                    })
                  : props.renderSlot('conversation.session.panel.section', owner, { only: section.id }),
              ]),
            ])
          }))
        : null,
    ])
  }
}, {
  props: [
    'sessionId', 'useVisibility', 'useSections', 'useProbes', 'useActivityItems', 'watchActivityItems',
    'createProbeRef', 'closeOverlay', 'moveSection', 'renderSlot', 'useContextMenu', 'useMediaQuery', 't',
  ],
  inheritAttrs: false,
})

let probeCounter = 0
function useIdFallback(): string {
  probeCounter += 1
  return `session-panel-probe-${probeCounter}`
}
