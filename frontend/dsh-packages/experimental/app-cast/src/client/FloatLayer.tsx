/** The application preview layer: each displayed capture in its own floating panel above the application. */
import { defineComponent, h } from 'vue'
import type { PropType } from 'vue'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { CastLayerInjected } from './mount.ts'
import { Panel } from './Panel.tsx'
import css from './FloatLayer.module.css'

/** Props of the `shell.overlay` preview layer. */
export type FloatLayerProps = PropsRuntime<'shell.overlay'> & PropsLocale<'appCast'> & InjectFace<CastLayerInjected>

function whole<T>(value: T): T {
  return value
}

/**
 * Draw one panel per displayed capture in a layer portalled to the document body, so the panels stack above the
 * application frame and the right Sidebar's floating panels.
 */
export const FloatLayer = defineComponent({
  name: 'FloatLayer',
  props: {
    useWindows: { type: Function as PropType<FloatLayerProps['useWindows']>, required: true },
    useFloats: { type: Function as PropType<FloatLayerProps['useFloats']>, required: true },
    useDocumentPortal: { type: Function as PropType<FloatLayerProps['useDocumentPortal']>, required: true },
    t: { type: Function as PropType<FloatLayerProps['t']>, required: true },
    raise: { type: Function as PropType<FloatLayerProps['raise']>, required: true },
    move: { type: Function as PropType<FloatLayerProps['move']>, required: true },
    resize: { type: Function as PropType<FloatLayerProps['resize']>, required: true },
    dismiss: { type: Function as PropType<FloatLayerProps['dismiss']>, required: true },
    retry: { type: Function as PropType<FloatLayerProps['retry']>, required: true },
    openPermissions: { type: Function as PropType<FloatLayerProps['openPermissions']>, required: true },
    attach: { type: Function as PropType<FloatLayerProps['attach']>, required: true },
    reducedMotion: { type: Function as PropType<FloatLayerProps['reducedMotion']>, required: true },
  },
  setup(props) {
    const Portal = props.useDocumentPortal()
    const windows = props.useWindows(whole)
    const floats = props.useFloats(whole)

    return () => {
      const { bounds, panels } = floats.value
      const shown = panels.flatMap((panel) => {
        const state = windows.value.find(item => item.id === panel.id)
        return state === undefined ? [] : [{ panel, state }]
      })
      if (shown.length === 0) return null
      const stacking = panels.toSorted((a, b) => a.layer - b.layer)
      return h(Portal, null, {
        default: () =>
          h(
            'div',
            { class: css.layer },
            shown.map(({ panel, state }) =>
              h(Panel, {
                key: panel.id,
                state,
                panel,
                bounds,
                depth: stacking.indexOf(panel) + 1,
                t: props.t,
                raise: props.raise,
                move: props.move,
                resize: props.resize,
                dismiss: props.dismiss,
                retry: props.retry,
                openPermissions: props.openPermissions,
                attach: props.attach,
                reducedMotion: props.reducedMotion,
              }),
            ),
          ),
      })
    }
  },
})
