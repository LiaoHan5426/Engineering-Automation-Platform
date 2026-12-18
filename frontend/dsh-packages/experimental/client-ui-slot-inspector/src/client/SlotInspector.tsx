/** Slot and Factory declaration tree with page-linked selection, picking, and details. */

import { computed, defineComponent, h, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PropType } from 'vue'
import {
  Button, IconChevronDownOutlineRegular, IconChevronRightOutlineRegular, JsonTree,
  IconCursorOutlineRegular, IconInspectOutlineRegular, IconScreenshotOutlineRegular, Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { JsonTreeLabels } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {
  HostObservable, InjectFace, LiveCompositionNode, LiveSlotNode, PropsLocale,
} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout-vue/client'
import type { DevtoolsTabProps } from '@deepseek-ai/dsh-experimental-inspector/client'
import {
  SlotHighlightController, SlotOverlayController, SlotPickerSession,
  revealOccurrence, sampleRenderedTargets, selectorOf, type SlotOccurrence, type SlotTarget,
} from './slot-dom.ts'
import { inspectProps } from './inspect-value.ts'
import { readOccurrenceDetails } from './react-occurrence.ts'
import css from './slot-inspector.module.css'

/** Injection face of the Slot inspector tab. */
export interface SlotInspectorInjected {
  readonly hooks: {
    /** Live declaration topology. */
    readonly tree: HostObservable<readonly LiveCompositionNode[]>
  }
}

/** Props of the Slot inspector tab. */
export type SlotInspectorProps =
  & DevtoolsTabProps
  & InjectFace<SlotInspectorInjected>
  & PropsLocale<'slotInspector'>

interface TreeModel {
  readonly roots: readonly LiveCompositionNode[]
  readonly nodes: ReadonlyMap<string, LiveCompositionNode>
  readonly parents: ReadonlyMap<string, string>
  readonly children: ReadonlyMap<string, readonly LiveCompositionNode[]>
}

interface TreeRow {
  readonly key: string
  readonly node: LiveCompositionNode
  readonly depth: number
}

function identityOf(node: LiveCompositionNode): string {
  return `${node.type}:${node.name}`
}

const EMPTY_OCCURRENCES: readonly SlotOccurrence[] = []

function sameOccurrences(left: readonly SlotOccurrence[], right: readonly SlotOccurrence[]): boolean {
  if (left.length !== right.length) return false
  return left.every((occurrence, index) => {
    const next = right[index]
    return next !== undefined && occurrence.element === next.element && occurrence.plugin === next.plugin
  })
}

function targetOf(node: LiveCompositionNode): SlotTarget {
  return { type: node.type, name: node.name }
}

function modelOf(nodes: readonly LiveCompositionNode[]): TreeModel {
  const compareNames = (left: LiveCompositionNode, right: LiveCompositionNode): number => {
    if (left.name < right.name) return -1
    if (left.name > right.name) return 1
    if (left.type < right.type) return -1
    if (left.type > right.type) return 1
    return 0
  }
  const orderChildren = (children: readonly LiveCompositionNode[]): LiveCompositionNode[] =>
    [...children].sort(compareNames)
  const roots = [
    ...nodes.filter(node => node.type !== 'factory'),
    ...nodes.filter(node => node.type === 'factory').sort(compareNames),
  ]
  const byKey = new Map<string, LiveCompositionNode>()
  const parents = new Map<string, string>()
  const orderedChildren = new Map<string, readonly LiveCompositionNode[]>()
  const visit = (siblings: readonly LiveCompositionNode[], parent: string | undefined): void => {
    for (const node of siblings) {
      const key = identityOf(node)
      byKey.set(key, node)
      if (parent !== undefined) parents.set(key, parent)
      const ordered = orderChildren(node.children)
      orderedChildren.set(key, ordered)
      visit(ordered, key)
    }
  }
  visit(roots, undefined)
  return { roots, nodes: byKey, parents, children: orderedChildren }
}

function pathTo(model: TreeModel, key: string): string[] {
  if (!model.nodes.has(key)) return []
  const path: string[] = [key]
  let current = model.parents.get(key)
  while (current !== undefined) {
    path.unshift(current)
    current = model.parents.get(current)
  }
  return path
}

function expandedPath(previous: ReadonlySet<string>, path: readonly string[]): ReadonlySet<string> {
  if (path.length === 0 || path.every(part => previous.has(part))) return previous
  const next = new Set(previous)
  for (const part of path) next.add(part)
  return next
}

function rowsOf(model: TreeModel, expanded: ReadonlySet<string>): TreeRow[] {
  const rows: TreeRow[] = []
  const visit = (children: readonly LiveCompositionNode[], depth: number): void => {
    for (const node of children) {
      const key = identityOf(node)
      rows.push({ key, node, depth })
      if (node.children.length > 0 && expanded.has(key)) visit(model.children.get(key) ?? [], depth + 1)
    }
  }
  visit(model.roots, 0)
  return rows
}

function packageNameOf(plugin: string | undefined): string | undefined {
  return plugin === undefined ? undefined : plugin.split('/').at(-1)
}

function typeLabel(t: SlotInspectorProps['t'], node: LiveCompositionNode): string {
  return node.type === 'factory' ? t('details.factory') : t('details.slot')
}

function detailRow(label: string, value: string) {
  return h('div', { class: css.detailRow }, [
    h('dt', null, label),
    h('dd', null, value),
  ])
}

function occupantKey(value: {
  readonly id?: string
  readonly key?: string
  readonly order?: number
  readonly priority: number
}): string {
  return JSON.stringify([value.id ?? null, value.key ?? null, value.order ?? null, value.priority])
}

function renderOccupantRow(
  occupant: LiveSlotNode['occupants'][number],
  module: string | undefined,
  t: SlotInspectorProps['t'],
  key: string,
) {
  let identity = '—'
  if (occupant.id !== undefined) identity = `id: ${occupant.id}`
  else if (occupant.key !== undefined) identity = `key: ${occupant.key}`
  return h('li', { key, class: css.occupant, 'data-active': occupant.active }, [
    h('code', { class: css.occupantIdentity }, identity),
    module !== undefined ? h('span', { class: css.occupantMeta, title: module }, module) : null,
    occupant.registrant !== undefined
      ? h('span', { class: css.occupantMeta, title: occupant.registrant }, occupant.registrant)
      : null,
    h('span', { class: css.occupantMeta }, `${t('details.order')} ${occupant.order ?? 0} · ${t('details.priority')} ${occupant.priority}`),
    h('span', { class: occupant.active ? css.activeBadge : css.shadowedBadge }, occupant.active ? t('details.active') : t('details.shadowed')),
  ])
}

function jsonTreeLabels(t: SlotInspectorProps['t']): JsonTreeLabels {
  return {
    copied: t('copied'),
    copyValue: t('copy.value'),
    collapseNode: t('collapse'),
    copyJson: t('copy.json'),
    expandNode: t('expand'),
    copyPath: t('copy.path'),
    copyPrettyJson: t('copy.prettyJson'),
    copyFailed: t('copy.failed'),
    copyCompactJson: t('copy.compactJson'),
    copyButtonTitle: action => t('copy.optionsHint', { action }),
  }
}

const PropsDisclosure = defineComponent({
  name: 'PropsDisclosure',
  props: {
    label: { type: String, required: true },
    value: { type: Object as PropType<Readonly<object>>, required: true },
    t: { type: Function as PropType<SlotInspectorProps['t']>, required: true },
    open: { type: Boolean, default: false },
  },
  setup(props) {
    const data = computed(() => inspectProps(props.value))
    const labels = computed(() => jsonTreeLabels(props.t))
    return () =>
      h('details', { class: css.propDisclosure, open: props.open }, [
        h('summary', { class: css.propSummary }, props.label),
        h('div', { class: css.propTree }, [
          h(JsonTree, {
            data: data.value,
            label: props.label,
            labels: labels.value,
            copyable: false,
            collapsedStringLines: 2,
          }),
        ]),
      ])
  },
})

const OccurrenceDetailsView = defineComponent({
  name: 'OccurrenceDetailsView',
  props: {
    occurrence: { type: Object as PropType<SlotOccurrence>, required: true },
    revision: { type: Array as PropType<readonly LiveCompositionNode[]>, required: true },
    t: { type: Function as PropType<SlotInspectorProps['t']>, required: true },
  },
  setup(props) {
    const details = ref(readOccurrenceDetails(props.occurrence.element))
    watch(
      [() => props.occurrence, () => props.revision],
      () => {
        void nextTick(() => {
          details.value = readOccurrenceDetails(props.occurrence.element)
        })
      },
      { flush: 'post' },
    )
    return () => {
      const current = details.value
      if (current === undefined) {
        return h('p', { class: css.sectionEmpty }, props.t('details.runtimeUnavailable'))
      }
      return h('div', { class: css.occurrenceDetails, 'data-slot-inspector-occurrence-details': '' }, [
        h('dl', { class: css.detailList }, [
          current.ownerModule !== undefined ? detailRow(props.t('details.ownerModule'), current.ownerModule) : null,
          ...(current.type === 'factory'
            ? [
              detailRow(props.t('details.module'), current.module ?? '—'),
              detailRow(props.t('details.registrant'), current.registrant ?? '—'),
            ]
            : []),
        ]),
        ...(current.type === 'slot'
          ? current.entries.length === 0
            ? [h('p', { class: css.sectionEmpty }, props.t('details.noEntry'))]
            : current.entries.map((entry, index) =>
              h('section', { class: css.occurrenceEntry, key: index }, [
                h('h4', { class: css.entryTitle }, `${props.t('details.entry')} #${index + 1}`),
                h('dl', { class: css.detailList }, [
                  detailRow(props.t('details.id'), entry.id ?? '—'),
                  entry.key !== undefined ? detailRow(props.t('details.key'), entry.key) : null,
                  detailRow(props.t('details.plugin'), entry.module ?? '—'),
                  detailRow(props.t('details.registrant'), entry.registrant ?? '—'),
                  entry.order !== undefined ? detailRow(props.t('details.order'), String(entry.order)) : null,
                  detailRow(props.t('details.priority'), String(entry.priority)),
                ]),
              ]),
            )
          : []),
        h(PropsDisclosure, { label: props.t('details.renderProps'), value: current.renderProps, t: props.t, open: true }),
      ])
    }
  },
})

function renderOccurrenceRow(params: {
  readonly key: number
  readonly occurrence: SlotOccurrence
  readonly index: number
  readonly target: SlotTarget
  readonly selected: boolean
  readonly expanded: boolean
  readonly revision: readonly LiveCompositionNode[]
  readonly onToggle: (element: HTMLElement) => void
  readonly onLocate: (element: HTMLElement) => void
  readonly t: SlotInspectorProps['t']
}) {
  const { occurrence, index, target, selected, expanded, revision, onToggle, onLocate, t } = params
  return h('li', { key: params.key, class: css.occurrenceItem }, [
    h('div', { class: css.occurrenceRow }, [
      h(
        'button',
        {
          type: 'button',
          class: css.occurrence,
          'data-slot-occurrence': '',
          'aria-pressed': selected,
          'aria-expanded': expanded,
          onClick: () => { onToggle(occurrence.element) },
        },
        [
          h('span', { class: css.occurrenceChevron, 'aria-hidden': 'true' }, [
            expanded ? h(IconChevronDownOutlineRegular) : h(IconChevronRightOutlineRegular),
          ]),
          h('span', { class: css.occurrenceIndex }, `#${index + 1}`),
          h('code', { class: css.selector }, selectorOf(target)),
          occurrence.plugin !== undefined
            ? h('span', { class: css.occurrencePlugin }, packageNameOf(occurrence.plugin))
            : null,
        ],
      ),
      h(
        Tooltip,
        { label: t('action.reveal'), side: 'left', portal: true },
        {
          default: () =>
            h(
              'button',
              {
                type: 'button',
                class: css.occurrenceLocate,
                'data-slot-occurrence-locate': '',
                'aria-label': t('action.reveal'),
                onClick: () => { onLocate(occurrence.element) },
              },
              [h(IconInspectOutlineRegular, { size: 13 })],
            ),
        },
      ),
    ]),
    expanded ? h(OccurrenceDetailsView, { occurrence, revision, t }) : null,
  ])
}

function occupantModulesOf(
  node: LiveCompositionNode | undefined,
  occurrences: readonly SlotOccurrence[],
): Map<string, string> {
  if (node?.type !== 'slot') return new Map<string, string>()
  const occupantCounts = new Map<string, number>()
  for (const occupant of node.occupants) {
    const key = occupantKey(occupant)
    occupantCounts.set(key, (occupantCounts.get(key) ?? 0) + 1)
  }
  const result = new Map<string, string>()
  const conflicts = new Set<string>()
  for (const occurrence of occurrences) {
    const details = readOccurrenceDetails(occurrence.element)
    if (details?.type !== 'slot') continue
    for (const entry of details.entries) {
      if (entry.module === undefined) continue
      const key = occupantKey(entry)
      if (occupantCounts.get(key) !== 1) continue
      const previous = result.get(key)
      if (previous !== undefined && previous !== entry.module) {
        conflicts.add(key)
        continue
      }
      result.set(key, entry.module)
    }
  }
  for (const key of conflicts) result.delete(key)
  return result
}

function renderDetailsPane(params: {
  readonly node: LiveCompositionNode | undefined
  readonly occurrences: readonly SlotOccurrence[]
  readonly target: SlotTarget | undefined
  readonly selectedOccurrence: Element | undefined
  readonly expandedOccurrences: ReadonlySet<Element>
  readonly revision: readonly LiveCompositionNode[]
  readonly onToggle: (element: HTMLElement) => void
  readonly onLocate: (element: HTMLElement) => void
  readonly t: SlotInspectorProps['t']
}) {
  const { node, occurrences, target, selectedOccurrence, expandedOccurrences, revision, onToggle, onLocate, t } = params
  if (node === undefined || target === undefined) {
    return h('div', { class: css.detailsEmpty }, [
      h('span', { class: css.detailsEmptyTitle }, t('details.title')),
      h('span', null, t('details.empty')),
    ])
  }
  const occupantModules = occupantModulesOf(node, occurrences)
  const isSlot = node.type === 'slot'
  return h('aside', { class: css.details, 'aria-label': t('details.title') }, [
    h('header', { class: css.detailsHeader }, [
      h('span', { class: css.typeBadge, 'data-type': node.type }, typeLabel(t, node)),
      h('code', { class: css.detailsName }, node.name),
    ]),
    h('div', { class: css.detailsScroller }, [
      h('section', { class: css.detailSection }, [
        h('h3', { class: css.sectionTitle }, t('details.declaration')),
        h('dl', { class: css.detailList }, [
          detailRow(t('details.kind'), isSlot ? node.kind : t('details.factory')),
          detailRow(t('details.scope'), node.scope),
          isSlot
            ? detailRow(t('details.declaredBy'), node.declaredBy ?? '—')
            : detailRow(t('details.registrant'), node.registrant ?? '—'),
          detailRow(t('details.children'), String(node.children.length)),
        ]),
      ]),
      isSlot
        ? h('section', { class: css.detailSection }, [
          h('h3', { class: css.sectionTitle }, [
            t('details.occupants'),
            h('span', { class: css.countBadge }, node.occupants.length),
          ]),
          node.occupants.length === 0
            ? h('p', { class: css.sectionEmpty }, t('details.noOccupants'))
            : h(
              'ul',
              { class: css.occupants },
              node.occupants.map((occupant, index) =>
                renderOccupantRow(
                  occupant,
                  occupant.active ? occupantModules.get(occupantKey(occupant)) : undefined,
                  t,
                  `${occupant.id ?? ''}:${occupant.key ?? ''}:${index}`,
                ),
              ),
            ),
        ])
        : null,
      h('section', { class: css.detailSection }, [
        h('h3', { class: css.sectionTitle }, [
          t('details.dom'),
          h('span', { class: css.countBadge }, occurrences.length),
        ]),
        occurrences.length === 0
          ? h('p', { class: css.sectionEmpty }, t('details.notRendered'))
          : h(
            'ul',
            { class: css.occurrences },
            occurrences.map((occurrence, index) =>
              renderOccurrenceRow({
                key: index,
                occurrence,
                index,
                target,
                selected: selectedOccurrence === occurrence.element,
                expanded: expandedOccurrences.has(occurrence.element),
                revision,
                onToggle,
                onLocate,
                t,
              }),
            ),
          ),
      ]),
    ]),
  ])
}

/**
 * Render the Slot declaration tree and its page-linked selection tools.
 */
export const SlotInspectorView = defineComponent({
  name: 'SlotInspectorView',
  props: {
    useTree: { type: Function as PropType<SlotInspectorProps['useTree']>, required: true },
    t: { type: Function as PropType<SlotInspectorProps['t']>, required: true },
  },
  setup(props) {
    const tree = props.useTree(value => value)
    const model = computed(() => modelOf(tree.value))
    const expanded = ref<ReadonlySet<string>>(new Set(['slot:root']))
    const selected = ref<string>()
    const selectedOccurrence = ref<Element>()
    const expandedOccurrences = ref<ReadonlySet<Element>>(new Set())
    const hovered = ref<string>()
    const picking = ref(false)
    const pickedHover = ref<{ readonly target: SlotTarget; readonly anchor: Element }>()
    const boxes = ref(false)
    const treeWidth = ref(56)
    const highlighter = new SlotHighlightController()
    const overlay = new SlotOverlayController()
    const rowRefs = new Map<string, HTMLElement>()
    let focusedSelection: string | undefined
    let drag: { pointerId: number } | undefined
    let occurrencesCache: { readonly targetKey: string | undefined; readonly list: readonly SlotOccurrence[] } = {
      targetKey: undefined,
      list: EMPTY_OCCURRENCES,
    }

    const selectedNode = computed(() => selected.value === undefined ? undefined : model.value.nodes.get(selected.value))
    const selectedTarget = computed(() => selectedNode.value === undefined ? undefined : targetOf(selectedNode.value))
    const hoveredNode = computed(() => hovered.value === undefined ? undefined : model.value.nodes.get(hovered.value))
    const hoveredTarget = computed(() => hoveredNode.value === undefined ? undefined : targetOf(hoveredNode.value))
    const rows = computed(() => rowsOf(model.value, expanded.value))

    const selectTarget = (target: SlotTarget, flash: boolean): void => {
      const key = `${target.type}:${target.name}`
      selectedOccurrence.value = undefined
      expandedOccurrences.value = new Set()
      selected.value = key
      expanded.value = expandedPath(expanded.value, pathTo(model.value, key))
      if (flash) highlighter.flash(target)
    }

    onMounted(() => {
      overlay.start()
    })

    onBeforeUnmount(() => {
      highlighter.dispose()
      overlay.dispose()
    })

    watch(
      [boxes, picking, pickedHover, hoveredTarget, selectedTarget, selectedOccurrence],
      () => {
        overlay.setScene({
          boxes: boxes.value,
          hover: picking.value ? pickedHover.value?.target : hoveredTarget.value,
          ...(picking.value && pickedHover.value !== undefined ? { hoverAnchor: pickedHover.value.anchor } : {}),
          selected: picking.value ? undefined : selectedTarget.value,
          selectedAnchor: picking.value ? undefined : selectedOccurrence.value,
        })
      },
      { immediate: true },
    )

    watch(
      picking,
      (isPicking, _prev, onCleanup) => {
        if (!isPicking) return
        pickedHover.value = undefined
        const session = new SlotPickerSession({
          onHover: (value) => { pickedHover.value = value },
          onPick: (target) => {
            selectTarget(target, true)
            picking.value = false
          },
          onCancel: () => { picking.value = false },
        })
        session.start()
        onCleanup(() => { session.dispose() })
      },
    )

    watch(
      [expanded, model, selected],
      () => {
        if (selected.value === undefined) {
          selectedOccurrence.value = undefined
          expandedOccurrences.value = new Set()
          focusedSelection = undefined
          return
        }
        if (model.value.nodes.size > 0 && !model.value.nodes.has(selected.value)) {
          selected.value = undefined
          selectedOccurrence.value = undefined
          expandedOccurrences.value = new Set()
          focusedSelection = undefined
          return
        }
        if (focusedSelection === selected.value) return
        const row = rowRefs.get(selected.value)
        if (row === undefined) return
        focusedSelection = selected.value
        row.focus({ preventScroll: true })
        if (typeof row.scrollIntoView === 'function') row.scrollIntoView({ block: 'nearest' })
      },
      { flush: 'post' },
    )

    const toggle = (key: string): void => {
      const collapsing = expanded.value.has(key)
      const next = new Set(expanded.value)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      expanded.value = next
      if (!collapsing || selected.value === undefined) return
      let parent = model.value.parents.get(selected.value)
      while (parent !== undefined) {
        if (parent === key) {
          selected.value = key
          selectedOccurrence.value = undefined
          expandedOccurrences.value = new Set()
          return
        }
        parent = model.value.parents.get(parent)
      }
    }

    const togglePicking = (): void => {
      hovered.value = undefined
      picking.value = !picking.value
    }
    const toggleBoxes = (): void => {
      boxes.value = !boxes.value
    }

    const toggleOccurrence = (element: HTMLElement): void => {
      selectedOccurrence.value = element
      const next = new Set(expandedOccurrences.value)
      if (next.has(element)) next.delete(element)
      else next.add(element)
      expandedOccurrences.value = next
    }

    const locateOccurrence = (element: HTMLElement): void => {
      if (selectedTarget.value === undefined) return
      selectedOccurrence.value = element
      if (revealOccurrence(selectedTarget.value, element)) {
        highlighter.flash(selectedTarget.value, element)
        return
      }
      selectedOccurrence.value = undefined
      expandedOccurrences.value = new Set()
    }

    const rowKeyDown = (event: KeyboardEvent, index: number): void => {
      const row = rows.value[index]
      if (row === undefined) return
      const move = (nextIndex: number): void => {
        const next = rows.value[nextIndex]
        if (next !== undefined) {
          selectTarget(targetOf(next.node), false)
          event.preventDefault()
        }
      }
      switch (event.key) {
        case 'ArrowDown':
          move(index + 1)
          break
        case 'ArrowUp':
          move(index - 1)
          break
        case 'Home':
          move(0)
          break
        case 'End':
          move(rows.value.length - 1)
          break
        case 'ArrowRight':
          if (row.node.children.length > 0) {
            if (!expanded.value.has(row.key)) toggle(row.key)
            else {
              const next = rows.value[index + 1]
              if (next !== undefined) selectTarget(targetOf(next.node), false)
            }
            event.preventDefault()
          }
          break
        case 'ArrowLeft': {
          if (row.node.children.length > 0 && expanded.value.has(row.key)) {
            event.preventDefault()
            toggle(row.key)
          } else {
            const parentKey = model.value.parents.get(row.key)
            const parent = parentKey === undefined ? undefined : model.value.nodes.get(parentKey)
            if (parent !== undefined) {
              event.preventDefault()
              selectTarget(targetOf(parent), false)
            }
          }
          break
        }
        case 'Enter':
        case ' ':
          event.preventDefault()
          selectTarget(targetOf(row.node), true)
          break
        default:
          break
      }
    }

    const beginTreeResize = (event: PointerEvent): void => {
      if (event.button !== 0) return
      event.preventDefault()
      ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
      drag = { pointerId: event.pointerId }
    }
    const resizeTree = (event: PointerEvent): void => {
      if (drag?.pointerId !== event.pointerId) return
      if (window.innerWidth <= 0) return
      const percent = (event.clientX / window.innerWidth) * 100
      treeWidth.value = Math.min(75, Math.max(20, percent))
    }
    const endTreeResize = (event: PointerEvent): void => {
      if (drag?.pointerId !== event.pointerId) return
      drag = undefined
      const el = event.currentTarget as HTMLElement
      if (el.hasPointerCapture(event.pointerId)) {
        el.releasePointerCapture(event.pointerId)
      }
    }

    return () => {
      const selectedKeyForOccurrences = selectedTarget.value === undefined
        ? undefined
        : `${selectedTarget.value.type}:${selectedTarget.value.name}`
      const renderedSample = sampleRenderedTargets(selectedKeyForOccurrences)
      const sampledOccurrences = renderedSample.occurrences
      let selectedOccurrences: readonly SlotOccurrence[]
      if (occurrencesCache.targetKey === selectedKeyForOccurrences
        && sameOccurrences(occurrencesCache.list, sampledOccurrences)) {
        selectedOccurrences = occurrencesCache.list
      } else {
        selectedOccurrences = sampledOccurrences
        occurrencesCache = { targetKey: selectedKeyForOccurrences, list: sampledOccurrences }
      }
      const elements = new Set<Element>(selectedOccurrences.map(occurrence => occurrence.element))
      const filteredExpanded = new Set([...expandedOccurrences.value].filter(element => elements.has(element)))
      if (filteredExpanded.size !== expandedOccurrences.value.size) {
        expandedOccurrences.value = filteredExpanded
      }
      if (selectedOccurrence.value !== undefined && !elements.has(selectedOccurrence.value)) {
        selectedOccurrence.value = undefined
      }

      let statusText: string | undefined
      if (picking.value) statusText = props.t('picker.instructions')
      else if (selectedTarget.value !== undefined && selectedOccurrences.length === 0) statusText = props.t('status.notMounted')
      const visibleSelection = selected.value !== undefined && rows.value.some(row => row.key === selected.value)
        ? selected.value
        : undefined

      return h(
        'section',
        {
          class: css.root,
          'data-slot-inspector-panel': '',
          'aria-label': props.t('tab.title'),
        },
        [
          h('div', { class: css.toolbar, role: 'toolbar', 'aria-label': props.t('tree.label') }, [
            h(
              Tooltip,
              { label: props.t('action.pick'), side: 'bottom', portal: true },
              {
                default: () =>
                  h(Button, {
                    variant: 'ghost',
                    size: 'sm',
                    class: css.iconButton,
                    'aria-label': props.t('action.pick'),
                    'aria-pressed': picking.value,
                    icon: h(IconCursorOutlineRegular, { size: 14 }),
                    onClick: togglePicking,
                  }),
              },
            ),
            h(
              Tooltip,
              { label: props.t('action.boxes'), side: 'bottom', portal: true },
              {
                default: () =>
                  h(Button, {
                    variant: 'ghost',
                    size: 'sm',
                    class: css.iconButton,
                    'aria-label': props.t('action.boxes'),
                    'aria-pressed': boxes.value,
                    icon: h(IconScreenshotOutlineRegular, { size: 14 }),
                    onClick: toggleBoxes,
                  }),
              },
            ),
            statusText !== undefined ? h('span', { class: css.status, role: 'status' }, statusText) : null,
          ]),
          h('div', { class: css.workspace }, [
            h('div', { class: css.treePane, style: { width: `${treeWidth.value}%` } }, [
              h('div', { class: css.scroller }, [
                rows.value.length === 0
                  ? h('div', { class: css.empty }, props.t('tree.empty'))
                  : h(
                    'div',
                    { class: css.tree, role: 'tree', 'aria-label': props.t('tree.label') },
                    rows.value.map((row, index) => {
                      const { node } = row
                      const hasChildren = node.children.length > 0
                      const open = expanded.value.has(row.key)
                      const toggleLabel = props.t(open ? 'tree.collapse' : 'tree.expand')
                      const disclosureIcon = open
                        ? h(IconChevronDownOutlineRegular, { size: 12 })
                        : h(IconChevronRightOutlineRegular, { size: 12 })
                      const disclosure = hasChildren
                        ? h(
                          'button',
                          {
                            type: 'button',
                            class: css.disclosure,
                            tabindex: -1,
                            'aria-label': toggleLabel,
                            onClick: (event: MouseEvent) => {
                              event.stopPropagation()
                              toggle(row.key)
                            },
                          },
                          [disclosureIcon],
                        )
                        : h('span', { class: css.disclosureSpacer, 'aria-hidden': 'true' })
                      const registrations = node.type === 'slot' ? node.occupants.length : undefined
                      const instances = renderedSample.counts.get(row.key) ?? 0
                      const registrationsLabel = registrations === undefined
                        ? undefined
                        : props.t('tree.registeredTitle', { count: String(registrations) })
                      const instancesLabel = props.t('tree.instancesTitle', { count: String(instances) })
                      return h(
                        'div',
                        {
                          key: row.key,
                          ref: (element: unknown) => {
                            if (element instanceof HTMLElement) rowRefs.set(row.key, element)
                            else rowRefs.delete(row.key)
                          },
                          class: css.row,
                          role: 'treeitem',
                          'aria-level': row.depth + 1,
                          'aria-expanded': hasChildren ? open : undefined,
                          'aria-selected': selected.value === row.key,
                          tabindex: visibleSelection === row.key || (visibleSelection === undefined && index === 0) ? 0 : -1,
                          'data-slot-tree-key': row.key,
                          'data-kind': node.type,
                          style: { '--tree-depth': String(row.depth) },
                          title: node.type === 'slot' ? node.declaredBy : node.registrant,
                          onMouseenter: () => { hovered.value = row.key },
                          onMouseleave: () => {
                            hovered.value = hovered.value === row.key ? undefined : hovered.value
                          },
                          onKeydown: (event: KeyboardEvent) => { rowKeyDown(event, index) },
                          onClick: () => { selectTarget(targetOf(node), true) },
                        },
                        [
                          disclosure,
                          h('span', { class: css.rowKind, 'data-kind': node.type }, node.type === 'factory' ? props.t('tree.factory') : node.kind),
                          h('span', { class: css.name }, node.name),
                          h('span', { class: css.counts }, [
                            registrations === undefined
                              ? null
                              : h(
                                'span',
                                {
                                  class: css.count,
                                  'data-tree-count': 'registrations',
                                  role: 'img',
                                  title: registrationsLabel,
                                  'aria-label': registrationsLabel,
                                },
                                [
                                  h('span', { class: css.countLabel, 'aria-hidden': 'true' }, props.t('tree.registeredShort')),
                                  h('span', { 'aria-hidden': 'true' }, registrations),
                                ],
                              ),
                            h(
                              'span',
                              {
                                class: css.count,
                                'data-tree-count': 'instances',
                                role: 'img',
                                title: instancesLabel,
                                'aria-label': instancesLabel,
                              },
                              [
                                h('span', { class: css.countLabel, 'aria-hidden': 'true' }, props.t('tree.instancesShort')),
                                h('span', { 'aria-hidden': 'true' }, instances),
                              ],
                            ),
                          ]),
                          h('span', { class: css.meta }, node.scope),
                        ],
                      )
                    }),
                  ),
              ]),
            ]),
            h('div', {
              class: css.splitter,
              role: 'separator',
              tabindex: 0,
              'aria-label': props.t('tree.resize'),
              'aria-orientation': 'vertical',
              'aria-valuemin': 20,
              'aria-valuemax': 75,
              'aria-valuenow': Math.round(treeWidth.value),
              onPointerdown: beginTreeResize,
              onPointermove: resizeTree,
              onPointerup: endTreeResize,
              onPointercancel: endTreeResize,
              onLostpointercapture: endTreeResize,
              onKeydown: (event: KeyboardEvent) => {
                let next: number | undefined
                if (event.key === 'ArrowLeft') next = treeWidth.value - 2
                else if (event.key === 'ArrowRight') next = treeWidth.value + 2
                else if (event.key === 'Home') next = 20
                else if (event.key === 'End') next = 75
                if (next === undefined) return
                event.preventDefault()
                treeWidth.value = Math.min(75, Math.max(20, next))
              },
            }),
            h('div', { class: css.detailsPane }, [
              renderDetailsPane({
                node: selectedNode.value,
                occurrences: selectedOccurrences,
                target: selectedTarget.value,
                selectedOccurrence: selectedOccurrence.value,
                expandedOccurrences: expandedOccurrences.value,
                revision: tree.value,
                onToggle: toggleOccurrence,
                onLocate: locateOccurrence,
                t: props.t,
              }),
            ]),
          ]),
        ],
      )
    }
  },
})
