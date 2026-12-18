/** A link rendered as a scannable QR code. */
import { computed, defineComponent, h } from 'vue'
import { encode } from 'uqr'
import css from './Dialog.module.css'

const QUIET_ZONE = 4

/**
 * Render one link as a QR code.
 */
export const QrCode = defineComponent({
  name: 'QrCode',
  props: {
    value: { type: String, required: true },
    label: { type: String, required: true },
  },
  setup(props) {
    const encoded = computed(() => {
      const code = encode(props.value)
      const parts: string[] = []
      code.data.forEach((row, y) => {
        row.forEach((dark, x) => { if (dark) parts.push(`M${x + QUIET_ZONE} ${y + QUIET_ZONE}h1v1h-1z`) })
      })
      return { size: code.size + QUIET_ZONE * 2, path: parts.join('') }
    })

    return () => {
      const { size, path } = encoded.value
      return h('svg', {
        class: css.qr,
        role: 'img',
        'aria-label': props.label,
        viewBox: `0 0 ${size} ${size}`,
        'shape-rendering': 'crispEdges',
      }, [
        h('rect', { width: size, height: size, fill: '#fff' }),
        h('path', { d: path, fill: '#000' }),
      ])
    }
  },
})
