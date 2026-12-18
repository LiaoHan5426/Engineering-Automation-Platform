/** Floating launcher that lists retained Host CPU captures and counts the unviewed ones. */
import type { Context } from '@deepseek-ai/cordis'
import { defineComponent, h, ref, watch } from 'vue'
import type { PropType } from 'vue'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { IconGaugeOutlineRegular, IconInspectOutlineRegular, IconRefreshOutlineRegular, Menu, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { MenuEntry } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout-vue/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer-vue/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type { StallProfileSummary } from '../../shared/stalls.ts'
import { zh, en, ja, es, fr, de, ru, pt } from './locales.ts'
import css from './launcher.module.css'

const NS = 'inspectorLauncher'
const ENTRY_ID = 'experimental-inspector.launcher'
const REFRESH_ID = 'refresh-captures'
const OPEN_PANEL_ID = 'open-inspector'
const BADGE_CAP = 99
const VIEWED_STORAGE_KEY = 'dsh.experimental-inspector.viewed-captures.v0'

function readViewed(): Set<string> {
  let raw: string | null
  try {
    raw = sessionStorage.getItem(VIEWED_STORAGE_KEY)
  } catch {
    return new Set()
  }
  if (raw === null) return new Set()
  try {
    const value: unknown = JSON.parse(raw)
    return new Set(Array.isArray(value) ? value.filter((key): key is string => typeof key === 'string') : [])
  } catch {
    return new Set()
  }
}

function writeViewed(viewed: ReadonlySet<string>): void {
  try {
    sessionStorage.setItem(VIEWED_STORAGE_KEY, JSON.stringify([...viewed]))
  } catch {
    // Storage disabled or full keeps viewed state in memory only.
  }
}

type CaptureState =
  | { readonly phase: 'loading' }
  | { readonly phase: 'ready'; readonly profiles: readonly StallProfileSummary[] }
  | { readonly phase: 'failed' }

interface InspectorLauncherInjected {
  readonly listCaptures: () => Promise<readonly StallProfileSummary[]>
  readonly markViewed: (profiles: readonly StallProfileSummary[]) => void
  readonly openPanel: (capture?: StallProfileSummary) => void
  readonly hooks: { readonly unread: HostObservable<number> }
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function captureTime(capturedAt: number, t: PropsLocale<typeof NS>['t'], now = Date.now()): string {
  const at = new Date(capturedAt)
  const time = t('time', { hour: pad(at.getHours()), minute: pad(at.getMinutes()), second: pad(at.getSeconds()) })
  if (at.toDateString() === new Date(now).toDateString()) return time
  const date = t('date', { year: at.getFullYear(), month: pad(at.getMonth() + 1), day: pad(at.getDate()) })
  return t('capturedAt', { date, time })
}

type LauncherProps = PropsRuntime<'shell.overlay'> & PropsLocale<typeof NS> & InjectFace<InspectorLauncherInjected>

const InspectorLauncher = defineComponent({
  name: 'InspectorLauncher',
  props: {
    t: { type: Function as PropType<LauncherProps['t']>, required: true },
    listCaptures: { type: Function as PropType<LauncherProps['listCaptures']>, required: true },
    markViewed: { type: Function as PropType<LauncherProps['markViewed']>, required: true },
    openPanel: { type: Function as PropType<LauncherProps['openPanel']>, required: true },
    useUnread: { type: Function as PropType<LauncherProps['useUnread']>, required: true },
  },
  setup(props) {
    const unread = props.useUnread(value => value)
    const open = ref(false)
    const attempt = ref(0)
    const state = ref<CaptureState>({ phase: 'loading' })
    const trigger = ref<HTMLButtonElement | null>(null)

    watch(
      [open, attempt],
      ([isOpen], _prev, onCleanup) => {
        if (!isOpen) return
        let current = true
        onCleanup(() => { current = false })
        state.value = { phase: 'loading' }
        void props.listCaptures().then((profiles) => {
          if (!current) return
          state.value = { phase: 'ready', profiles: [...profiles].reverse() }
          props.markViewed(profiles)
        }, () => {
          if (current) state.value = { phase: 'failed' }
        })
      },
    )

    const select = (id: string): void => {
      if (id === REFRESH_ID) {
        state.value = { phase: 'loading' }
        attempt.value += 1
        return
      }
      trigger.value?.focus()
      const currentState = state.value
      props.openPanel(currentState.phase === 'ready' ? currentState.profiles.find(profile => profile.id === id) : undefined)
      open.value = false
    }

    const close = (): void => { open.value = false }

    return () => {
      const currentState = state.value
      const profiles = currentState.phase === 'ready' ? currentState.profiles : []
      const items: MenuEntry[] = [{ type: 'label', id: 'heading', text: props.t('heading') }]
      if (currentState.phase === 'loading') items.push({ id: 'loading', label: props.t('loading'), disabled: true })
      else if (currentState.phase === 'failed') items.push({ id: 'failed', label: props.t('failed'), disabled: true })
      else if (profiles.length === 0) items.push({ id: 'empty', label: props.t('empty'), disabled: true })
      for (const profile of profiles) {
        items.push({
          id: profile.id,
          label: h('span', { class: css.capture }, [
            h('time', { datetime: new Date(profile.capturedAt).toISOString() }, captureTime(profile.capturedAt, props.t)),
            h('span', { class: css.duration }, `${Math.round(profile.durationMs)} ${props.t('milliseconds')}`),
          ]),
        })
      }
      const label = unread.value > 0 ? props.t('launcherUnread', { count: unread.value }) : props.t('launcher')

      return h(Menu, {
        open: open.value,
        portal: true,
        autoFocus: true,
        side: 'top',
        align: 'end',
        listClassName: css.menu,
        anchorRef: trigger.value,
        items,
        footer: [
          { id: REFRESH_ID, label: props.t('refresh'), icon: h(IconRefreshOutlineRegular, { size: 14 }) },
          { id: OPEN_PANEL_ID, label: props.t('openPanel'), icon: h(IconInspectOutlineRegular, { size: 14 }) },
        ],
        onSelect: select,
        onClose: close,
        anchor: h(
          Tooltip,
          { label, side: 'top', align: 'end', portal: true },
          {
            default: () =>
              h(
                'button',
                {
                  ref: trigger,
                  type: 'button',
                  class: css.launcher,
                  'aria-label': label,
                  'aria-haspopup': 'menu',
                  'aria-expanded': open.value,
                  onClick: () => { open.value = !open.value },
                },
                [
                  h(IconGaugeOutlineRegular, { size: 16 }),
                  unread.value > 0
                    ? h('span', { class: css.badge, 'aria-hidden': 'true' }, unread.value > BADGE_CAP ? `${BADGE_CAP}+` : String(unread.value))
                    : null,
                ],
              ),
          },
        ),
      })
    }
  },
})

/**
 * Register the floating capture launcher in the frame overlay.
 */
export function registerInspectorLauncher(ctx: Context, openPanel: (capture?: StallProfileSummary) => void): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }))
  ctx.slots.inject('shell.overlay', () => {
    const unread = createSnapshotStore(0)
    let latest: readonly StallProfileSummary[] = []
    let viewed = readViewed()
    const keyOf = (profile: StallProfileSummary): string => `${profile.id}:${profile.capturedAt}`
    const publish = (): void => {
      unread.set(latest.filter(profile => !viewed.has(keyOf(profile))).length)
    }
    const retain = (profiles: readonly StallProfileSummary[]): void => {
      const retained = new Set(profiles.map(keyOf))
      viewed = new Set([...viewed].filter(key => retained.has(key)))
    }
    const markViewed = (profiles: readonly StallProfileSummary[]): void => {
      retain(latest)
      for (const profile of profiles) viewed.add(keyOf(profile))
      writeViewed(viewed)
      publish()
    }
    let received = false
    const stopStalls = ctx.inspector.stalls.subscribe((profiles) => {
      latest = profiles
      if (received || profiles.length > 0) {
        retain(profiles)
        writeViewed(viewed)
      }
      received = received || profiles.length > 0
      publish()
    })
    const unregister = ctx.slots.register({
      name: 'shell.overlay', id: ENTRY_ID, locale: NS,
      inject: (): InspectorLauncherInjected => ({
        listCaptures: () => ctx.inspector.stalls.list(),
        markViewed,
        openPanel,
        hooks: { unread },
      }),
    }, InspectorLauncher)
    return () => { unregister(); stopStalls() }
  })
}
