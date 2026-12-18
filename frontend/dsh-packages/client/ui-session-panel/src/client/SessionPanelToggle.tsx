/** Session header entry that shows or hides the Session panel. */
import {
  defineComponent, h, onBeforeUnmount, onMounted, shallowRef, useId, watch, watchEffect,
  type CSSProperties, type VNodeChild,
} from 'vue'
import { Button, IconFlatListOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {} from '@deepseek-ai/dsh-client-ui-responsive/client'
import { panelElementId, toggleElementId } from './element-ids.ts'
import { createBorderGlowController, type BorderGlowController } from './glow.ts'
import type { SessionIslandPart, SessionPanelToggleProps } from './slots.ts'
import { presentationOf } from './visibility.ts'
import css from './SessionPanelToggle.module.css'

/** No source reports, so a Session without reports keeps one array identity. */
const NO_ISLAND: readonly SessionIslandPart[] = []

const Collapse = defineComponent((props: {
  shown: boolean
  className?: string | undefined
}, { slots }) => {
  return () => h('span', {
    class: `${css.collapse} ${props.className ?? ''}`,
    'data-collapsed': props.shown ? undefined : '',
    'aria-hidden': 'true',
  }, [h('span', null, slots.default?.())])
}, { props: ['shown', 'className'], inheritAttrs: false })

/** Accessible session header toggle, including border glow and Session island. */
export const SessionPanelToggle = defineComponent((props: SessionPanelToggleProps) => {
  const nameId = useId()
  const islandId = useId()
  const dockable = props.useDockable(entries => entries.get(props.sessionId))
  const shown = props.useVisibility(visibility => presentationOf(dockable.value === true, visibility, props.sessionId) !== 'hidden')
  const island = props.useIsland(entries => entries.get(props.sessionId))
  const reducedMotion = props.useMediaQuery('(prefers-reduced-motion: reduce)')
  const glowRef = shallowRef<HTMLSpanElement | null>(null)
  const trackRef = shallowRef<HTMLSpanElement | null>(null)
  let glowController: BorderGlowController | null = null

  watch(
    () => [props.sessionId, props.watchIsland] as const,
    ([sessionId, watchIsland], _prev, onCleanup) => {
      const stop = watchIsland(sessionId)
      onCleanup(stop)
    },
    { immediate: true },
  )

  onMounted(() => {
    const glow = glowRef.value
    const track = trackRef.value
    if (glow === null || track === null) return
    glowController = createBorderGlowController(glow, track, {
      head: css.beadHead,
      tail: css.beadTail,
    })
  })

  onBeforeUnmount(() => {
    glowController?.dispose()
    glowController = null
  })

  watchEffect(() => {
    const currentIsland = island.value ?? NO_ISLAND
    const hasRunning = currentIsland.some(part => part.count !== 0)
    glowController?.setActive(hasRunning && !reducedMotion, reducedMotion)
  })

  return () => {
    const currentIsland = island.value ?? NO_ISLAND
    const available = dockable.value !== undefined
    const open = available && shown.value
    const running = currentIsland.filter(part => part.count !== 0)
    const hasRunning = running.length > 0
    const summarized = available && hasRunning && !open
    const label = available ? props.t(open ? 'toggle.hide' : 'toggle.show') : props.t('toggle.unavailable')
    const labelledBy = summarized ? `${nameId} ${islandId}` : nameId

    return h(Tooltip, { label, side: 'bottom', delayMs: 500 }, {
      default: () => h(Button, {
        size: 'sm',
        id: toggleElementId(props.sessionId),
        class: css.trigger,
        'aria-expanded': open,
        'aria-controls': open ? panelElementId(props.sessionId) : undefined,
        'aria-disabled': available ? undefined : true,
        'aria-labelledby': labelledBy,
        'data-session-panel-toggle': '',
        'data-running': hasRunning ? '' : undefined,
        onClick: () => { props.toggle(props.sessionId) },
      }, {
        default: (): VNodeChild[] => [
          h(Collapse, { shown: !summarized, className: css.glyph }, {
            default: () => h(IconFlatListOutlineRegular, { size: 16 }),
          }),
          ...currentIsland.map(({ id, title, count }) => {
            const shownCount = count !== undefined && count > 0 ? count : undefined
            return h(Collapse, { key: id, shown: summarized && count !== 0, className: css.part }, {
              default: () => [
                h('span', { class: css.icon }, [
                  props.renderSlot('conversation.session.panel.activity.icon', {}, { entryKey: id }),
                ]),
                h(Collapse, { shown: running.every(part => part.id === id), className: css.title }, {
                  default: () => title,
                }),
                h('span', {
                  class: css.count,
                  style: { '--digits': shownCount === undefined ? 0 : String(shownCount).length } as CSSProperties,
                }, shownCount !== undefined ? [h('span', { key: shownCount }, String(shownCount))] : []),
              ],
            })
          }),
          h('span', { id: nameId, class: css.name }, props.t('panel.name')),
          summarized
            ? h('span', { id: islandId, class: css.name },
                running.map(({ title, count }) => count === undefined ? title : props.t('island.part', { title, count })).join(props.t('island.separator')))
            : null,
          h('span', { ref: glowRef, class: css.glow, 'aria-hidden': 'true' }, [
            h('span', { ref: trackRef, class: css.track }),
          ]),
        ],
      }),
    })
  }
}, { props: ['sessionId', 'renderSlot', 'useDockable', 'useVisibility', 'useIsland', 'watchIsland', 'toggle', 'useMediaQuery', 't'], inheritAttrs: false })
