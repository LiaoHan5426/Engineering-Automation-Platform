/**
 * New Session option: the execution host and directory the Session's tool calls run on.
 */
import { defineComponent, h, onBeforeUnmount, shallowRef } from 'vue'
import {
  IconChevronDownOutlineRegular, IconHubOutlineRegular, Menu, Tooltip, type MenuEntry,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { DirectoryBrowserListing } from '@deepseek-ai/dsh-client-ui-directory-picker-browse-vue/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation-vue/client'
import { HarnessError } from '@deepseek-ai/dsh-error'
import type { RemoteFailure, RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import type { ExecHostOptionHost, ExecHostOptionListing, ExecHostOptionRefusedReason, ExecHostOptionState } from '../types.ts'
import type { ExecHostFace } from './controller.ts'
import type { ExecHostLocaleKey, NS } from './locales.ts'
import css from './ExecHostOption.module.css'

const LOCAL = 'local'
const HOST = 'host:'
const DIRECTORY_READ_FAILED = 'EXEC_HOST_DIRECTORY_READ_FAILED'
const REFUSED_COPY = {
  sessionLocked: 'refusedUse',
  invalidSelection: 'invalidSelection',
  aliasConflict: 'aliasConflict',
} as const satisfies Record<ExecHostOptionRefusedReason, ExecHostLocaleKey>

interface Chosen {
  readonly name: string
  readonly handle: string
  readonly cwd: string
}

type Refusal =
  | { readonly kind: 'use'; readonly host: string; readonly failure: RemoteFailure }
  | { readonly kind: 'local'; readonly failure: RemoteFailure }

export type ExecHostOptionProps = InjectFace<ExecHostFace> & PropsLocale<typeof NS> & PropsRenderFactories

type Translate = ExecHostOptionProps['t']

const hostIcon = h(IconHubOutlineRegular, { size: 14 })

function browserListing(listing: ExecHostOptionListing): DirectoryBrowserListing {
  return {
    path: listing.path,
    home: listing.home,
    crumbs: listing.crumbs,
    entries: listing.directories,
    truncated: listing.truncated,
  }
}

function tipOf(chosen: Chosen | undefined, listed: ExecHostOptionHost | undefined, t: Translate): string {
  if (chosen === undefined) return t('tipLocal')
  if (listed === undefined) return t('tipStale', { handle: chosen.handle, cwd: chosen.cwd })
  return t('tipHost', { host: chosen.name, cwd: chosen.cwd })
}

function refusalTextOf(refusal: Refusal, t: Translate): string {
  const { failure } = refusal
  if (failure.code === 'execHostOption/refused') {
    if (refusal.kind === 'local') return t('refusedLocal')
    return t(REFUSED_COPY[failure.details.reason], { host: refusal.host })
  }
  if (failure.code === 'execHostOption/unavailable') {
    if (refusal.kind === 'local') return t('localUnavailable')
    return t(failure.details.reason ?? 'switchFailed', { host: refusal.host })
  }
  if (refusal.kind === 'local') return t('localFailed')
  if (failure.code === 'execHostOption/unknown-host') return t('invalidSelection', { host: refusal.host })
  return t('switchFailed', { host: refusal.host })
}

function listingFailureText(failure: RemoteFailure, path: string | undefined, host: string, t: Translate): string {
  if (failure.code === 'execHostOption/not-a-directory') {
    return t('missingDirectory', { path: failure.details.path })
  }
  if (failure.code === 'execHostOption/unknown-host') return t('invalidSelection', { host })
  if (failure.code === 'execHostOption/unavailable' && failure.details.reason !== undefined) {
    return t(failure.details.reason, { host })
  }
  return path === undefined ? t('hostReadFailed', { host }) : t('directoryReadFailed', { path, host })
}

export const ExecHostOption = defineComponent((props: ExecHostOptionProps) => {
  const snapshot = props.useExecHost(value => value)
  props.ensure()
  return () => {
    const s = snapshot.value
    if (s.status !== 'ready') return null
    if (s.state.selection === null && s.state.hosts.length === 0) return null
    return h(ReadyOption, {
      state: s.state,
      listDirectories: props.listDirectories,
      select: props.select,
      clear: props.clear,
      t: props.t,
      renderFactorySlot: props.renderFactorySlot,
    })
  }
}, { props: ['useExecHost', 'ensure', 'listDirectories', 'select', 'clear', 't', 'renderFactorySlot'], inheritAttrs: false })

type ReadyOptionProps = Pick<ExecHostOptionProps, 'listDirectories' | 'select' | 'clear' | 't' | 'renderFactorySlot'> & {
  readonly state: ExecHostOptionState
}

const ReadyOption = defineComponent((props: ReadyOptionProps) => {
  const open = shallowRef(false)
  const browsing = shallowRef<ExecHostOptionHost | undefined>(undefined)
  const refusal = shallowRef<Refusal | undefined>(undefined)
  const working = shallowRef(false)
  let reading: AbortController | undefined

  onBeforeUnmount(() => { reading?.abort() })

  const close = (): void => {
    reading?.abort()
    open.value = false
    refusal.value = undefined
  }

  const listDirectory = async (path: string | undefined, signal?: AbortSignal): Promise<DirectoryBrowserListing> => {
    reading?.abort()
    const controller = new AbortController()
    reading = controller
    const call = AbortSignal.any(signal === undefined ? [controller.signal] : [signal, controller.signal])
    const host = browsing.value
    if (host === undefined) throw new Error('no execution host is being browsed')
    const answer = await props.listDirectories(host.handle, path, call)
    if (!answer.ok) {
      const message = listingFailureText(answer.error, path, host.displayName, props.t)
      throw new HarnessError(message, DIRECTORY_READ_FAILED, { cause: answer.error })
    }
    return browserListing(answer.value)
  }

  const settle = (call: Promise<RemoteResult<unknown>>, refused: (failure: RemoteFailure) => Refusal): void => {
    working.value = true
    refusal.value = undefined
    void call.then((answer) => {
      working.value = false
      if (answer.ok) { browsing.value = undefined; close(); return }
      refusal.value = refused(answer.error)
    })
  }

  const choose = (id: string): void => {
    if (id === LOCAL) {
      settle(props.clear(), failure => ({ kind: 'local', failure }))
      return
    }
    const host = props.state.hosts.find(entry => `${HOST}${entry.handle}` === id)
    if (host === undefined) return
    refusal.value = undefined
    open.value = false
    browsing.value = host
  }

  const openDirectory = (path: string): void => {
    const host = browsing.value
    if (host === undefined) return
    settle(props.select(host.handle, path), failure => ({ kind: 'use', host: host.displayName, failure }))
  }

  const closeBrowser = (): void => {
    reading?.abort()
    browsing.value = undefined
  }

  return () => {
    const { hosts, selection } = props.state
    const listed = selection === null ? undefined : hosts.find(host => host.handle === selection.host)
    const chosen = selection === null
      ? undefined
      : { name: listed?.displayName ?? props.t('stale'), handle: selection.host, cwd: selection.cwd }
    const tip = tipOf(chosen, listed, props.t)
    const entries: MenuEntry[] = [
      { type: 'label', id: 'current', text: chosen === undefined ? props.t('tipLocal') : props.t('current', { host: chosen.name, cwd: chosen.cwd }) },
      { id: LOCAL, label: props.t('label'), icon: hostIcon, disabled: working.value },
    ]
    if (hosts.length > 0) {
      entries.push({ type: 'separator', id: 'hosts' })
      for (const host of hosts) {
        entries.push({ id: `${HOST}${host.handle}`, label: host.displayName, icon: hostIcon, disabled: working.value })
      }
    }
    return h('span', { class: css.root, 'data-exec-host': '' }, [
      h(Menu, {
        open: open.value,
        anchor: h(Tooltip, { label: tip, side: 'bottom', portal: true, delayMs: 500 }, {
          default: () => h('button', {
            type: 'button',
            class: css.option,
            'aria-haspopup': 'menu',
            'aria-expanded': open.value,
            'aria-label': tip,
            disabled: working.value,
            'data-selected': selection === null ? undefined : '',
            'data-open': open.value ? '' : undefined,
            onClick: () => { if (open.value) close(); else open.value = true },
          }, [
            hostIcon,
            h('span', { class: css.name }, chosen === undefined ? props.t('label') : chosen.name),
            chosen === undefined ? null : h('span', { class: css.directory }, ` · ${chosen.cwd}`),
            h(IconChevronDownOutlineRegular, { size: 12, class: css.chevron }),
          ]),
        }),
        items: entries,
        onSelect: choose,
        onClose: close,
        className: css.anchor,
        listClassName: css.menu,
        side: 'bottom',
        align: 'end',
        portal: true,
        dense: true,
        maxVisibleRows: 8,
        selectedId: selection === null ? LOCAL : `${HOST}${selection.host}`,
      }),
      refusal.value === undefined ? null : h('span', { class: css.refusal, role: 'status' }, refusalTextOf(refusal.value, props.t)),
      browsing.value === undefined
        ? null
        : props.renderFactorySlot('directory.browser.dialog', {
            open: true,
            busy: working.value,
            listDirectory,
            onOpen: openDirectory,
            onClose: closeBrowser,
          }, { fallback: null }),
    ])
  }
}, { props: ['state', 'listDirectories', 'select', 'clear', 't', 'renderFactorySlot'], inheritAttrs: false })
