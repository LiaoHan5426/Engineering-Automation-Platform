/**
 * A change request's labels on one line: labels that do not fit fold into a `+N` chip whose tooltip names every label.
 */
import { defineComponent, h, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { CSSProperties, PropType } from 'vue'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ChangeRequestLabel } from '@deepseek-ai/dsh-experimental-forge/types'
import type { NS } from '../locales.ts'
import css from './ReviewPage.module.css'

type Translate = PropsLocale<typeof NS>['t']

const CHIP_RESERVE = 36

export function fittingLabels(widths: readonly number[], available: number, chip: number): number {
  let used = 0
  for (const width of widths) used += width
  if (used <= available) return widths.length
  let shown = 0
  used = 0
  for (const width of widths) {
    if (used + width + chip > available) break
    used += width
    shown += 1
  }
  return shown
}

function labelStyle(color: string | null): CSSProperties | undefined {
  if (color === null || !/^[0-9a-f]{6}$/i.test(color)) return undefined
  const value = Number.parseInt(color, 16)
  const luminance = (0.299 * (value >> 16) + 0.587 * ((value >> 8) & 0xff) + 0.114 * (value & 0xff)) / 255
  return { background: `#${color}`, color: luminance > 0.6 ? '#1f2328' : '#ffffff', borderColor: 'transparent' }
}

/**
 * Render the labels on one line.
 */
export const ReviewLabels = defineComponent({
  name: 'ReviewLabels',
  props: {
    labels: { type: Array as PropType<readonly ChangeRequestLabel[]>, required: true },
    truncated: { type: Boolean, required: true },
    t: { type: Function as PropType<Translate>, required: true },
  },
  setup(props) {
    const line = ref<HTMLSpanElement | null>(null)
    const shown = ref(props.labels.length)
    let observer: ResizeObserver | undefined

    const measure = (): void => {
      const element = line.value
      if (element === null) return
      const items = [...element.querySelectorAll<HTMLElement>('[data-forge-label]')]
      const gap = Number.parseFloat(getComputedStyle(element).columnGap) || 0
      const chip = element.querySelector<HTMLElement>('[data-forge-label-more]')
      shown.value = fittingLabels(
        items.map(item => item.offsetWidth + gap),
        element.clientWidth,
        (chip?.offsetWidth ?? CHIP_RESERVE) + gap,
      )
    }

    onMounted(() => {
      measure()
      if (line.value !== null) {
        observer = new ResizeObserver(measure)
        observer.observe(line.value)
      }
    })
    onBeforeUnmount(() => { observer?.disconnect() })
    watch(() => props.labels, () => {
      shown.value = props.labels.length
      void nextTick(measure)
    }, { flush: 'post' })

    return () => {
      if (props.labels.length === 0) return null
      const hidden = props.labels.length - shown.value
      const all = props.labels.map(label => label.name).join(props.t('reviewPage.labelSeparator'))
      return h(
        'span',
        { ref: line, class: css.labels, 'aria-label': props.t('reviewPage.labelsAll', { labels: all }), role: 'group' },
        [
          ...props.labels.map((label, index) =>
            h(
              'span',
              {
                key: label.name,
                class: css.label,
                style: labelStyle(label.color),
                'data-forge-label': '',
                'data-hidden': index >= shown.value ? '' : undefined,
                'aria-hidden': 'true',
              },
              label.name,
            ),
          ),
          hidden > 0 || props.truncated
            ? h(
              Tooltip,
              { label: all, side: 'bottom', openOnClick: true, maxWidth: 360 },
              {
                default: () =>
                  h(
                    'button',
                    {
                      type: 'button',
                      class: css.labelMore,
                      'data-forge-label-more': '',
                      'aria-label': props.t('reviewPage.labelsAll', { labels: all }),
                    },
                    props.truncated
                      ? props.t('reviewPage.labelsMoreTruncated', { count: hidden })
                      : props.t('reviewPage.labelsMore', { count: hidden }),
                  ),
              },
            )
            : null,
        ],
      )
    }
  },
})
