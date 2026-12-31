// Model and operations.
export type {
  ApplyResult, DockMode, DockZone, FloatRect, LayoutNode, LayoutOp, LayoutState, NodeId,
  PaneAttachment, PaneHost, PaneId, PaneNode, SplitAxis, SplitDirection, SplitId,
  SplitNode, TabId, TabNavigation, TabOpenMode, TabRecord,
} from './contract/types.ts'
export { applyOp, replay } from './engine/operations.ts'
export {
  canStepBack, canStepForward, EMPTY_HISTORY, isFocusOp, record, recordedOps,
  Sequencer, stepBack, stepForward,
} from './engine/sequence.ts'
export type { History, HistoryEntry, HistoryStep } from './engine/sequence.ts'
export {
  dockPaneIds, findParent, findTabPane, getNode, getPane, getSplit, getTab, topRightPaneId,
} from './engine/tree.ts'

// Interaction limits and geometry.
export {
  canSplit, clampSizes, DOCK_EDGE_FRACTION, DOCK_ZONES, dockPaneCount,
  FLOAT_DEFAULT_SIZE, FLOAT_MIN_SIZE, MAX_DOCK_PANES, MIN_PANE_FRACTION, zoneAt, zoneSplit,
} from './engine/constraints.ts'
export {
  containsPoint, dividerSizes, DRAG_THRESHOLD, floatRectAt, halvesFit, insertionIndex,
  movedRect, passedThreshold, resizedRect, SPLIT_MINIMUMS, zoneInRect,
} from './engine/geometry.ts'
export type { DropTarget, HalvesFit, PaneMeasure, Rect, Size, SplitMinimums } from './engine/geometry.ts'

// Intent planning: the shared decisions, as pure functions.
export {
  activeDockPaneId, findContentTab, findPaneContentTab, planAddTab, planDropTab, planDuplicateTab, planFloatTab,
  planOpenContent, planPlaceTab, planResizeSplit, planSetExpanded, planSetMode,
  planSettle, planSplitPane, planUnfloatPane,
} from './engine/planner.ts'
export type { Mint, OpenContentInput, PlannedTab } from './engine/planner.ts'

// The intent layer's stateful embedding, and its seeds.
export { DockController } from './engine/controller.ts'
export type { DockControllerOptions, DockSnapshot } from './engine/controller.ts'
export { createIdMinter, createInitialState } from './engine/initial.ts'
export type { IdMinter, TabFactory } from './engine/initial.ts'

// Outward contracts.
export type { DockIntents, DockLabels, TabMenuExtras, TabRenderer } from './contract/adapter.ts'

// Vue surface.
export { DockSurface } from './components/DockSurface.ts'
export type { DockSurfaceProps } from './components/DockSurface.ts'
export { FloatLayer } from './components/FloatLayer.ts'
export type { FloatLayerProps } from './components/FloatLayer.ts'
export { DockLayout } from './components/DockSurface.ts'
export type { DockLayoutProps } from './components/DockSurface.ts'

/** Browser plugin body of the `immediately` row, which registers nothing; other bundles require the exports of this module. */
export function apply(): void {}
