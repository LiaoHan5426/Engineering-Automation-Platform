import { h, normalizeClass, defineComponent, computed, type VNodeChild } from 'vue'
/**
 * Renders one flat search result row: the marked title and either a readable content excerpt or the Workspace label.
 * @see [Search](../../../README.md#search)
 */
import type { PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots/client'
import { HoverCard, IconUnarchiveOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { abbreviateHomePath } from '@deepseek-ai/dsh-util-workspace-path'
import type { WorkspaceBrowserProps } from '../contract/slots.ts'
import { PHRASE_GAP, type SearchResultNode } from '../tree.ts'
import { SessionHoverContent, SessionStatusDots, sessionStatuses, type RowTranslate } from './Rows.tsx'
import css from './Rows.module.css'

export const SearchResultItem = defineComponent(
  (
    props: {
      result: SearchResultNode
      query: string
      currentId: string | undefined
      onOpen: (id: SearchResultNode['id']) => void
      onUnarchive: (id: SearchResultNode['id']) => void
      now: number
      home?: string | undefined
      t: RowTranslate
    } & Pick<WorkspaceBrowserProps, 'useSessionAccess'> &
      PropsRenderSlots<'sidebar.session.row.hover'>,
  ) => {
    const canUnarchive = props.useSessionAccess(
      computed(() => props.result.id),
      'workspace/unarchiveSession',
    )

    return () => {
      const selected = props.result.id === props.currentId
      const statuses = sessionStatuses(props.result, props.t)
      const primaryStatus = statuses[0]
      const title = plainTitle(props.result.title)
      const workspace = props.result.workspace || props.t('group.ungrouped')
      const excerpt = props.result.field === 'title' ? undefined : props.result.snippet

      const ownRow = h(
        'div',
        {
          class: normalizeClass([css.searchResultRow, selected && css.selected, props.result.archived && css.archived]),
          role: 'treeitem',
          'aria-selected': selected,
          'aria-description': props.result.archived ? props.t('toast.archivedNotOpenable') : undefined,
          onClick: () => {
            props.onOpen(props.result.id)
          },
        },
        [
          h('span', { class: css.searchResultHeading }, [
            h('span', { class: css.slot }, [
              !props.result.archived && primaryStatus.state !== 'idle' ? h(SessionStatusDots, { statuses }) : null,
            ]),
            h('span', { class: css.searchResultTitle }, [
              title === '' ? props.t('session.untitled') : markedText(title, queryRanges(title, props.query)),
            ]),
            props.result.archived && canUnarchive.value
              ? h('span', { class: css.rowActions }, [
                  h(
                    Tooltip,
                    { label: props.t('actions.unarchive'), side: 'bottom', align: 'end', delayMs: 500, portal: true },
                    {
                      default: () =>
                        h(
                          'button',
                          {
                            type: 'button',
                            class: css.iconButton,
                            'aria-label': props.t('menu.unarchiveSession'),
                            onClick: (e: MouseEvent) => {
                              e.stopPropagation()
                              props.onUnarchive(props.result.id)
                            },
                          },
                          [h(IconUnarchiveOutlineRegular, { size: 14 })],
                        ),
                    },
                  ),
                ])
              : null,
          ]),
          h('span', { class: css.searchResultMeta }, [
            excerpt === undefined
              ? h(
                  'span',
                  { class: css.searchResultWorkspace },
                  markedText(workspace, queryRanges(workspace, props.query)),
                )
              : h(
                  'span',
                  { class: css.searchResultSnippet },
                  highlightedSnippet(excerpt, props.result.highlights ?? [], props.result.field),
                ),
          ]),
        ],
      )

      return h(
        HoverCard,
        {
          openDelayMs: 800,
          grouped: true,
          ...(props.result.title === '' ? {} : { copyText: props.result.title }),
          copyLabel: props.t('copy'),
          copiedLabel: props.t('hover.copied'),
        },
        {
          anchor: () => ownRow,
          default: () =>
            h(SessionHoverContent, {
              node: props.result,
              cwd:
                props.result.cwd === undefined
                  ? undefined
                  : abbreviateHomePath(props.result.cwd, props.home),
              now: props.now,
              renderSlot: props.renderSlot,
              t: props.t,
            }),
        },
      )
    }
  },
  {
    props: ['result', 'query', 'currentId', 'onOpen', 'onUnarchive', 'useSessionAccess', 'now', 'renderSlot', 'home', 't'],
  },
)

const SNIPPET_LEAD_CHARS = 16
const NON_WORD = /^[^\p{L}\p{N}\p{M}_]*$/u

function leadingMatch(text: string, ranges: readonly { start: number; end: number }[]): number {
  let best = { start: ranges[0]?.start ?? 0, length: 0 }
  let run = best
  let previousEnd = -Infinity
  for (const { start, end } of ranges) {
    const joins = start - previousEnd <= PHRASE_GAP && NON_WORD.test(text.slice(previousEnd, start))
    run = joins ? { start: run.start, length: run.length + end - start } : { start, length: end - start }
    if (run.length > best.length) best = run
    previousEnd = end
  }
  return best.start
}

function plainTitle(title: string): string {
  return title.replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+)/u, '').trim()
}

function queryRanges(text: string, query: string | undefined): NonNullable<SearchResultNode['highlights']> {
  const lower = text.toLowerCase()
  if (lower.length !== text.length || !query) return []
  const found: Array<{ start: number; end: number }> = []
  for (const term of query.replaceAll('"', ' ').toLowerCase().split(/\s+/u)) {
    if (term === '') continue
    for (let at = lower.indexOf(term); at !== -1; at = lower.indexOf(term, at + 1)) {
      found.push({ start: at, end: at + term.length })
    }
  }
  found.sort((left, right) => left.start - right.start || right.end - left.end)
  const merged: Array<{ start: number; end: number }> = []
  for (const range of found) {
    const last = merged.at(-1)
    if (last !== undefined && range.start <= last.end) last.end = Math.max(last.end, range.end)
    else merged.push({ ...range })
  }
  return merged
}

function markedText(text: string, ranges: NonNullable<SearchResultNode['highlights']>): VNodeChild[] {
  const parts: VNodeChild[] = []
  let cursor = 0
  for (const { start, end } of ranges) {
    if (start > cursor) parts.push(text.slice(cursor, start))
    parts.push(h('mark', { key: start, class: css.searchHighlight }, text.slice(start, end)))
    cursor = end
  }
  if (cursor < text.length) parts.push(text.slice(cursor))
  return parts
}

const JSON_ESCAPES: Readonly<Record<string, string>> = { '"': '"', '\\': '\\', '/': '/' }

function displayedUnit(source: string): string {
  if (source.startsWith('\\u')) return String.fromCharCode(Number.parseInt(source.slice(2), 16))
  const escaped = source.length === 2 && source.startsWith('\\') ? JSON_ESCAPES[source[1] as string] : undefined
  return escaped ?? ' '
}

interface ReadableText {
  readonly text: string
  readonly from: readonly number[]
  readonly to: readonly number[]
}

function readable(text: string, field: SearchResultNode['field']): ReadableText {
  const units = field === 'tool-call' ? /(?:\s|\\[nrt])+|\\(?:u[0-9a-fA-F]{4}|["\\/])/gu : /\s+/gu
  let shown = ''
  const from: number[] = []
  const to: number[] = []
  let cursor = 0
  const copy = (until: number): void => {
    for (; cursor < until; cursor += 1) {
      from.push(shown.length)
      to.push(shown.length)
      shown += text[cursor] as string
    }
  }
  for (const unit of text.matchAll(units)) {
    copy(unit.index)
    const source = unit[0]
    const start = shown.length
    shown += displayedUnit(source)
    from.push(start)
    to.push(start)
    for (let index = 1; index < source.length; index += 1) {
      from.push(start)
      to.push(shown.length)
    }
    cursor = unit.index + source.length
  }
  copy(text.length)
  from.push(shown.length)
  to.push(shown.length)
  return { text: shown, from, to }
}

function highlightedSnippet(
  snippet: string,
  highlights: NonNullable<SearchResultNode['highlights']>,
  field: SearchResultNode['field'],
): VNodeChild[] {
  const shown = readable(snippet, field)
  const ranges = highlights.flatMap(({ start, end }) =>
    end <= start || end > snippet.length
      ? []
      : [{ start: shown.from[start] as number, end: shown.to[end] as number }],
  )
  const first = leadingMatch(shown.text, ranges)
  let cursor = first > SNIPPET_LEAD_CHARS ? first - SNIPPET_LEAD_CHARS : 0
  const unit = shown.text.charCodeAt(cursor)
  if (cursor > 0 && unit >= 0xdc00 && unit <= 0xdfff) cursor -= 1
  const parts: VNodeChild[] = cursor === 0 ? [] : ['…']
  for (const { start, end } of ranges) {
    if (start < cursor || end <= start) continue
    if (start > cursor) parts.push(shown.text.slice(cursor, start))
    parts.push(h('mark', { key: start, class: css.searchHighlight }, shown.text.slice(start, end)))
    cursor = end
  }
  if (cursor < shown.text.length) parts.push(shown.text.slice(cursor))
  return parts
}
