/**
 * The docked split tree: nested flex runs sized by each split's fractions, with a
 * draggable divider between neighbours.
 */
import { Fragment, defineComponent, h, type DefineComponent, type PropType } from 'vue'
import clsx from 'clsx'
import type { LayoutState, NodeId, SplitId } from '../contract/types.ts'
import { getNode } from '../engine/tree.ts'
import type { PaneCallbacks } from './render.ts'
import { TabPanel } from './TabPanel.ts'
import css from './dockkit.module.css'

/** Fractions a live divider drag is previewing for one split. */
export interface SizePreview {
  readonly splitId: SplitId
  readonly sizes: readonly number[]
}

/** One subtree of the docked layout. */
export interface PaneTreeProps {
  readonly state: LayoutState
  readonly nodeId: NodeId
  readonly callbacks: PaneCallbacks
  readonly preview: SizePreview | undefined
}

/** Render a split or pane node and everything under it. */
export const PaneTree: DefineComponent<PaneTreeProps> = defineComponent({
  name: 'PaneTree',
  props: {
    state: { type: Object as PropType<LayoutState>, required: true },
    nodeId: { type: String as unknown as PropType<NodeId>, required: true },
    callbacks: { type: Object as PropType<PaneCallbacks>, required: true },
    preview: { type: Object as PropType<SizePreview | undefined>, default: undefined },
  },
  setup(props) {
    return () => {
      const node = getNode(props.state, props.nodeId)
      if (node.kind === 'pane') {
        return h(TabPanel, { state: props.state, pane: node, callbacks: props.callbacks })
      }
      const sizes = props.preview !== undefined && props.preview.splitId === node.id ? props.preview.sizes : node.sizes
      return h('div', {
        class: clsx(css.split, node.axis === 'row' ? css.splitRow : css.splitColumn),
        'data-dockkit-split': node.id,
      }, node.children.map((childId, index) =>
        h(Fragment, { key: childId }, [
          index > 0
            ? h('div', {
              class: css.divider,
              'data-dockkit-divider': `${node.id}:${index - 1}`,
              onPointerdown: (event: PointerEvent) => { props.callbacks.onDividerPressed(node.id, index - 1, event) },
            })
            : null,
          h('div', {
            class: css.splitCell,
            'data-dockkit-cell': `${node.id}:${index}`,
            style: { flexGrow: String(sizes[index]) },
          }, [
            h(PaneTree, { state: props.state, nodeId: childId, callbacks: props.callbacks, preview: props.preview }),
          ]),
        ]),
      ))
    }
  },
}) as unknown as DefineComponent<PaneTreeProps>
