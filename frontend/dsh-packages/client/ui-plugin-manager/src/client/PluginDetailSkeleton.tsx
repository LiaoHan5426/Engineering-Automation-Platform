/** Placeholders for an explicitly requested detail target while Host inventory loads. */
import { defineComponent, h } from 'vue'
import detail from './UnifiedPluginDetail.module.css'
import page from './PluginManagerPage.module.css'
import css from './PluginDetailSkeleton.module.css'

export const PluginDetailSkeleton = defineComponent(
  (props: { readonly label: string }) => {
    const fill = page.skeletonFill
    return () =>
      h(
        'section',
        {
          class: `${detail.detail} ${css.skeleton}`,
          role: 'status',
          'aria-label': props.label,
          'data-plugin-loading': '',
        },
        [
          h('div', { 'aria-hidden': 'true' }, [
            h('div', { class: detail.hero }, [
              h('div', { class: detail.identity }, [
                h('span', { class: `${detail.icon} ${css.icon} ${fill}` }),
                h('div', { class: detail.headingRow }, [h('span', { class: `${css.title} ${fill}` })]),
                h('div', { class: `${detail.description} ${css.description}` }, [
                  h('span', { class: `${css.line} ${fill}` }),
                  h('span', { class: `${css.line} ${css.short} ${fill}` }),
                ]),
                h('div', { class: detail.actions }, [
                  h('span', { class: `${css.action} ${css.primaryAction} ${fill}` }),
                  h('span', { class: `${css.action} ${fill}` }),
                ]),
              ]),
            ]),
            h('div', { class: detail.sectionNavigation }, [
              h('div', { class: `${detail.tabs} ${css.tabs}` }, [
                h('span', { class: `${css.tab} ${fill}` }),
                h('span', { class: `${css.tab} ${fill}` }),
                h('span', { class: `${css.tab} ${css.informationTab} ${fill}` }),
              ]),
            ]),
            h('div', { class: `${detail.columns} ${css.columns}` }, [
              h('div', { class: detail.main }, [
                h('span', { class: `${css.sectionTitle} ${fill}` }),
                h(
                  'div',
                  { class: css.paragraph },
                  [0, 1, 2].map(index => h('span', { key: index, class: `${css.line} ${fill}` })),
                ),
                h('span', { class: `${css.sectionTitle} ${fill}` }),
                h(
                  'div',
                  { class: css.paragraph },
                  [0, 1].map(index => h('span', { key: index, class: `${css.line} ${fill}` })),
                ),
              ]),
              h('aside', { class: `${detail.rail} ${css.rail}` }, [
                h('div', { class: css.metadata }, [
                  h('span', { class: `${css.metadataTitle} ${fill}` }),
                  h(
                    'div',
                    { class: page.facts },
                    [0, 1, 2].map(row =>
                      h('div', { key: row, class: css.fact }, [
                        h('span', { class: `${css.factLabel} ${fill}` }),
                        h('span', { class: `${css.factValue} ${fill}` }),
                      ]),
                    ),
                  ),
                ]),
              ]),
            ]),
          ]),
        ],
      )
  },
  { props: ['label'] },
)
