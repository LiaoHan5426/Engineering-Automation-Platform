/** Shared compact presentation for draft and sent text quotes. */
import { defineComponent, h, Fragment, type PropType } from 'vue'
import { IconCloseOutlineRegular } from './icons/index.tsx'
import { HoverCard } from './HoverCard.tsx'
import css from './QuotePreview.module.css'

function QuoteMarkIcon({ className }: { readonly className?: string | undefined }) {
  return h('svg', { width: 16, height: 16, class: className, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true }, [
    h('g', { transform: 'translate(6.8 2.4)' }, [
      h('path', {
        d: 'M2.8125 0.583008L3.2002 1.16602C2.43912 1.6713 1.88491 2.41238 1.60547 3.25684H2.98926V6.70605H0V4.52148C1.96593e-05 2.70313 0.9109 1.00575 2.42578 0L2.8125 0.583008Z',
        fill: 'currentColor',
      }),
      h('path', {
        d: 'M7.50781 0.583008L7.89551 1.16602C7.13443 1.6713 6.58022 2.41238 6.30078 3.25684H7.68457V6.70605H4.69531V4.52148C4.69533 2.70313 5.60621 1.00575 7.12109 0L7.50781 0.583008Z',
        fill: 'currentColor',
      }),
    ]),
  ])
}

/** Optional whole-quote removal control supplied by an editable owner. */
export interface QuotePreviewRemoval {
  /** Localized accessible name for the removal button. */
  readonly label: string
  /** Remove the complete owning quote node. */
  readonly onRemove: () => void
}

/** Owner-supplied readable form of a quote whose exact text is long structured content. */
export interface QuoteSummary {
  readonly label: string
  readonly title: string
  readonly detail?: string | undefined
  readonly body: string
}

/** Presentation inputs for one compact quote excerpt. */
export interface QuotePreviewProps {
  readonly text: string
  readonly summary?: QuoteSummary | undefined
  readonly removal?: QuotePreviewRemoval | undefined
}

export const QuotePreview = defineComponent({
  name: 'QuotePreview',
  props: {
    text: { type: String, required: true },
    summary: Object as PropType<QuoteSummary>,
    removal: Object as PropType<QuotePreviewRemoval>,
  },
  setup(props) {
    return () => {
      const { text, summary, removal } = props
      const remove = (event: MouseEvent): void => {
        event.preventDefault()
        event.stopPropagation()
        removal?.onRemove()
      }
      const preview = h(
        'span',
        { class: css.quote, 'data-quote-preview': '', 'data-removable': removal === undefined ? undefined : '' },
        [
          removal === undefined
            ? h('span', { class: css.marker, 'aria-hidden': true }, [h(QuoteMarkIcon, { className: css.quoteMark })])
            : h(
                'button',
                {
                  type: 'button',
                  class: css.remove,
                  'aria-label': removal.label,
                  onPointerdown: (event: PointerEvent) => {
                    event.preventDefault()
                    event.stopPropagation()
                  },
                  onKeydown: (event: KeyboardEvent) => {
                    event.stopPropagation()
                  },
                  onClick: remove,
                },
                [
                  h(QuoteMarkIcon, { className: css.quoteMark }),
                  h(IconCloseOutlineRegular, { size: 12, className: css.closeMark ?? '' }),
                ],
              ),
          h('span', { class: css.source, 'data-quote-preview-text': '' }, [
            summary === undefined
              ? text
              : h(Fragment, null, [
                  h('span', { 'aria-hidden': 'true' }, [summary.label]),
                  h('span', { class: css.visuallyHidden }, [
                    summary.detail === undefined ? summary.title : `${summary.title} ${summary.detail}`,
                  ]),
                  ' ',
                  h('span', { class: css.inlineBody }, [summary.body]),
                ]),
          ]),
        ],
      )
      return h(
        HoverCard,
        { inline: true, grouped: true, fitContent: true, openDelayMs: 0 },
        {
          anchor: () => preview,
          default: () =>
            summary === undefined
              ? h('span', { class: css.popoverText, 'data-quote-popover': '', 'aria-hidden': 'true' }, [text])
              : h('span', { class: css.summary, 'data-quote-popover': '', 'aria-hidden': 'true' }, [
                  h('span', { class: css.summaryTitle }, [summary.title]),
                  summary.detail !== undefined && h('span', { class: css.summaryDetail }, [summary.detail]),
                  h('span', { class: css.summaryBody }, [summary.body]),
                ]),
        },
      )
    }
  },
})
