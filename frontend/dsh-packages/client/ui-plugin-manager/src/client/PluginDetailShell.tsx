/**
 * Shared unified detail hero and reusable `plugins.detail.shell` Component Factory.
 */
import { computed, defineComponent, h, ref, type VNodeChild } from 'vue'
import {
  Button,
  IconPackageAddOutlineRegular,
  IconWarningOutlineRegular,
  PluginArtworkDefault,
  PluginArtworkSubagent,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { FactoryComponentPropsOf } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from './slot-contract.ts'
import type { BundleDocumentImage } from './BundleDetailSection.tsx'
import type { Translate } from './presentation.ts'
import css from './PluginManagerPage.module.css'
import unified from './UnifiedPluginDetail.module.css'

export const CARD_ARTWORK_SIZE = 36
export const ROW_ARTWORK_SIZE = 30

export const PackageArtwork = defineComponent(
  (props: { readonly src: string | undefined; readonly row?: boolean; readonly size?: number }) => {
    const failedSource = ref<string | undefined>(undefined)
    const size = computed(() => props.size ?? (props.row ? ROW_ARTWORK_SIZE : CARD_ARTWORK_SIZE))
    return () => {
      const Fallback = props.row ? PluginArtworkSubagent : PluginArtworkDefault
      return props.src === undefined || props.src === failedSource.value
        ? h(Fallback, { size: size.value })
        : h('img', {
            class: css.packageImage,
            src: props.src,
            width: size.value,
            height: size.value,
            alt: '',
            onError: () => {
              failedSource.value = props.src
            },
          })
    }
  },
  { props: ['src', 'row', 'size'] },
)

export const BundleFeaturePreview = defineComponent(
  (props: { readonly image: BundleDocumentImage; readonly title: string; readonly t: Translate }) => {
    const settled = ref<{ readonly source: string; readonly status: 'ready' | 'failed' } | undefined>(undefined)
    const observeImage = (element: unknown) => {
      if (element instanceof HTMLImageElement && element.complete) {
        const status = element.naturalWidth > 0 ? 'ready' : 'failed'
        if (settled.value?.source !== props.image.src || settled.value?.status !== status) {
          settled.value = { source: props.image.src, status }
        }
      }
    }

    return () => {
      const source = props.image.src
      const failed = settled.value?.status === 'failed' && settled.value.source === source
      const loading = !failed && !(settled.value?.status === 'ready' && settled.value.source === source)
      const alt = props.image.alt || props.t('unifiedPreviewFor', { name: props.title })

      return h('div', { class: unified.preview, 'data-plugin-preview': '' }, [
        h(
          'div',
          {
            class: unified.previewStage,
            'data-preview-loading': loading || undefined,
            'aria-busy': loading,
          },
          failed
            ? [
                h(
                  'span',
                  {
                    class: unified.previewMissing,
                    role: 'status',
                    'aria-label': props.t('unifiedPreviewMissing'),
                  },
                  [h(IconWarningOutlineRegular, { size: 24, 'aria-hidden': 'true' })],
                ),
              ]
            : [
                loading
                  ? h('span', {
                      class: `${unified.previewSkeleton} ${css.skeletonFill}`,
                      'data-plugin-preview-skeleton': '',
                      'aria-hidden': 'true',
                    })
                  : null,
                h('img', {
                  key: source,
                  ref: observeImage,
                  src: source,
                  width: 640,
                  height: 360,
                  alt,
                  onLoad: () => {
                    settled.value = { source, status: 'ready' }
                  },
                  onError: () => {
                    settled.value = { source, status: 'failed' }
                  },
                }),
              ],
        ),
      ])
    }
  },
  { props: ['image', 'title', 't'] },
)

export const PluginDetailHero = defineComponent(
  (props: {
    readonly iconSrc: string | undefined
    readonly title: string
    readonly badges?: VNodeChild
    readonly description?: string | undefined
    readonly actions?: VNodeChild
    readonly preview?: BundleDocumentImage | undefined
    readonly previewKey?: string | undefined
    readonly hasError?: boolean
    readonly t: Translate
  }) => {
    return () =>
      h(
        'div',
        { class: unified.hero, 'data-has-preview': props.preview !== undefined ? 'true' : 'false' },
        [
          h(
            'div',
            { class: unified.identity, 'data-has-error': props.hasError || undefined },
            [
              h('span', { class: unified.icon, 'aria-hidden': 'true' }, [
                h(PackageArtwork, { ...(props.iconSrc === undefined ? {} : { key: props.iconSrc }), src: props.iconSrc }),
              ]),
              h(
                'div',
                {
                  class: unified.headingRow,
                  ...(props.description === undefined ? { 'data-no-description': '' } : {}),
                },
                [h('h3', null, props.title), props.badges],
              ),
              props.description === undefined ? null : h('p', { class: unified.description }, props.description),
              h('div', { class: unified.actions }, [props.actions]),
            ],
          ),
          props.preview === undefined
            ? null
            : h(BundleFeaturePreview, {
                ...(props.previewKey === undefined ? {} : { key: props.previewKey }),
                image: props.preview,
                title: props.title,
                t: props.t,
              }),
        ],
      )
  },
  { props: ['iconSrc', 'title', 'badges', 'description', 'actions', 'preview', 'previewKey', 'hasError', 't'] },
)

export const PluginDetailShell = defineComponent(
  (props: FactoryComponentPropsOf<'plugins.detail.shell'>) => {
    return () => {
      const { iconSrc, title, statusTag, description, notice, primaryAction, preview, facts, t } = props
      const primaryActionNode =
        primaryAction !== undefined
          ? h(
              Button,
              {
                variant: 'primary',
                size: 'md',
                class: unified.actionControl,
                'aria-label': primaryAction.ariaLabel,
                onClick: primaryAction.onClick,
              },
              {
                ...(primaryAction.icon === 'install'
                  ? { icon: () => h(IconPackageAddOutlineRegular, { size: 16 }) }
                  : {}),
                default: () => primaryAction.label,
              },
            )
          : null

      return h('div', { class: unified.detail }, [
        notice !== undefined
          ? h('div', { class: `${css.failure} ${unified.shellNotice}` }, [
              h(IconWarningOutlineRegular, { className: css.failureIcon, 'aria-hidden': 'true' }),
              h('p', { class: css.failureText, role: 'status' }, notice.message),
              notice.onAction !== undefined && notice.actionLabel !== undefined
                ? h(
                    Button,
                    {
                      variant: 'outline',
                      size: 'sm',
                      disabled: notice.retryBusy,
                      onClick: notice.onAction,
                    },
                    { default: () => notice.actionLabel },
                  )
                : null,
            ])
          : null,
        h(PluginDetailHero, {
          iconSrc,
          title,
          badges: statusTag === undefined ? null : h(Tag, { className: css.statusTag ?? '' }, { default: () => statusTag }),
          description,
          actions: primaryActionNode,
          preview: preview === undefined ? undefined : { src: preview.src, alt: preview.alt ?? '' },
          previewKey: preview?.src,
          t,
        }),
        facts !== undefined
          ? h('div', { class: unified.shellFactsArea }, [
              h(
                'section',
                {
                  class: unified.shellFacts,
                  'aria-label': facts.title,
                  'data-plugin-versions': '',
                },
                [
                  h('h4', null, facts.title),
                  h(
                    'dl',
                    { class: unified.shellFactsList },
                    facts.items.map(item =>
                      h('div', { key: item.label }, [
                        h('dt', null, item.label),
                        h(
                          'dd',
                          null,
                          item.mono
                            ? [h('code', { 'data-plugin-name': item.packageName ? '' : undefined }, item.value)]
                            : item.value,
                        ),
                      ]),
                    ),
                  ),
                ],
              ),
            ])
          : null,
      ])
    }
  },
  { props: ['iconSrc', 'title', 'statusTag', 'description', 'notice', 'primaryAction', 'preview', 'facts', 't'] },
)
