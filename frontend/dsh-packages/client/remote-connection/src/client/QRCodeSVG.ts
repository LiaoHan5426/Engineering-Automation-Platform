/** Lightweight Vue SVG QR code component backed by Nayuki's qrcodegen. */
import { computed, defineComponent, h, type PropType } from 'vue'
import { ERROR_LEVEL_MAP, generatePath, qrcodegen } from './qrcodegen.js'

export const QRCodeSVG = defineComponent({
  name: 'QRCodeSVG',
  props: {
    value: { type: String, required: true },
    size: { type: Number, default: 128 },
    level: { type: String as PropType<'L' | 'M' | 'Q' | 'H'>, default: 'L' },
    marginSize: { type: Number, default: 0 },
    bgColor: { type: String, default: '#FFFFFF' },
    fgColor: { type: String, default: '#000000' },
    title: { type: String as PropType<string | undefined>, default: undefined },
    className: { type: String as PropType<string | undefined>, default: undefined },
  },
  setup(props, { attrs }) {
    const rendered = computed(() => {
      const segments = qrcodegen.QrSegment.makeSegments(props.value)
      const qr = qrcodegen.QrCode.encodeSegments(segments, ERROR_LEVEL_MAP[props.level])
      const cells = qr.getModules()
      const margin = Math.max(Math.floor(props.marginSize), 0)
      const numCells = cells.length + margin * 2
      return {
        numCells,
        fgPath: generatePath(cells, margin),
      }
    })
    return () => {
      const { numCells, fgPath } = rendered.value
      return h('svg', {
        ...attrs,
        height: props.size,
        width: props.size,
        viewBox: `0 0 ${numCells} ${numCells}`,
        class: [props.className, attrs.class],
      }, [
        props.title ? h('title', null, props.title) : null,
        h('path', { fill: props.bgColor, d: `M0,0 h${numCells}v${numCells}H0z`, 'shape-rendering': 'crispEdges' }),
        h('path', { fill: props.fgColor, d: fgPath, 'shape-rendering': 'crispEdges' }),
      ])
    }
  },
})
