// @vitest-environment jsdom
import { contextMenuHook, responsiveHooks, themeSnapshot } from '@deepseek-ai/dsh-client-test-runtime'
import { createDocumentPortal } from '@deepseek-ai/dsh-client-ui-renderer-vue/src/client/document-portal.ts'
import type { ConfigPageForm } from '../src/client/slot-contract.ts'
import { createEvent, fireEvent as domFireEvent, screen, waitFor, within } from '@testing-library/dom'
import { act, cleanup, render } from '../../../test-support/client-runtime/src/vue-test.ts'
const fireEvent = new Proxy(
  (...args: Parameters<typeof domFireEvent>) => act(() => domFireEvent(...args)),
  {
    get(_target, prop: keyof typeof domFireEvent) {
      if (prop === 'click') {
        return (...args: Parameters<typeof domFireEvent.click>) =>
          act(() => {
            if (args[0] instanceof HTMLButtonElement && args[0].disabled) return false
            return domFireEvent.click(...args)
          })
      }
      if (prop === 'change') {
        return (...args: Parameters<typeof domFireEvent.change>) =>
          act(() => {
            domFireEvent.input(...args)
            return domFireEvent.change(...args)
          })
      }
      const fn = domFireEvent[prop] as (...args: unknown[]) => unknown
      return (...args: unknown[]) => act(() => fn(...args))
    },
  },
) as unknown as {
  (...args: Parameters<typeof domFireEvent>): Promise<boolean>
} & {
  [K in keyof typeof domFireEvent]: (...args: Parameters<(typeof domFireEvent)[K]>) => Promise<boolean>
}
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type { ChangeResult, PluginEntryId, PluginInstallRequestId, PluginUpdateResult, PluginVersion, RegistryAttempt } from '@deepseek-ai/dsh-api-remotes/client'
import { allowAllAccess, bindSnapshotSelector, stubConfigForm } from '@deepseek-ai/dsh-client-test-runtime'
import type { ConfigForm, ConfigFormSnapshot, SettingsMirrorSnapshot, SettingsSectionOwnerProps, SettingsSectionViewProps } from '@deepseek-ai/dsh-client-ui-settings/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { ClientEntryState } from '@deepseek-ai/dsh-client-modules/client'
import { MenuItemButton } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { Fragment, h, type VNodeChild as ReactNode } from 'vue'
import type { LocaleSnapshot } from '@deepseek-ai/dsh-client-locale/client'
import { BundleDetailSection } from '../src/client/BundleDetailSection.tsx'
import { bundleDetailKey, type BundleDetailsState } from '../src/client/detail-store.ts'
import { createNavigationStore } from '../src/client/navigation-store.ts'
import { PluginManagerPage } from '../src/client/PluginManagerPage.tsx'
import { PluginRefreshToast } from '../src/client/PluginRefreshToast.tsx'
import type { PluginManagerPageProps } from '../src/client/index.ts'
import type { PluginTab } from '../src/client/tab-ledger.ts'
import type { ConfigLedger } from '../src/client/config-ledger.ts'
import type { ContributedSection } from '../src/client/section-ledger.ts'
import { rowKey, type InstallState, type PackageRow, type PackageView, type PluginManagerState, type UpdateState, type VersionCheck } from '../src/client/manager-store.ts'
import { INSTALL_GIT_EXAMPLE, INSTALL_PATH_EXAMPLE, en, zh, type PluginManagerLocaleKey } from '../src/client/locales.ts'
import type { PluginActivationOwnerProps, PluginAddActionsProps, PluginDetailProps, PluginTabProps, PluginsSubject } from '../src/client/slot-contract.ts'

/** The renderer's portal into this test document, as a mounted Slot receives it. */
const Portal = createDocumentPortal(document)

beforeEach(() => { localStorage.clear() })
afterEach(cleanup)

const translate = (dict: typeof en): PluginManagerPageProps['t'] => ((key: PluginManagerLocaleKey, params?: Record<string, string>): string =>
  Object.entries(params ?? {}).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, value),
    dict[key],
  )) as PluginManagerPageProps['t']

const t = translate(en)

function pkg(overrides: Partial<PackageView> = {}): PackageView {
  return {
    name: 'dsh-better-sidebar',
    official: overrides.optional === true,
    availability: overrides.installed === false ? 'installation' : 'profile',
    version: '0.16.0',
    installed: true,
    optional: false,
    removable: true,
    enabled: true,
    rows: [],
    ...overrides,
  }
}

function row(overrides: Partial<PackageRow> = {}): PackageRow {
  return { entryId: 'include:sidebar' as PluginEntryId, rowId: 'sidebar', moduleName: 'dsh-better-sidebar', enabled: true, phase: 'active', ...overrides }
}

const INCOMPATIBLE = { name: 'dsh-late', version: '2.0.0', runtimeVersion: '0.1.0', requirements: { '@deepseek-ai/dsh': '^0.2.0', '@deepseek-ai/dsh-core': '^0.2.0' } }
/** The English sentence an incompatibility of {@link INCOMPATIBLE}, optionally renamed, reads as. */
const incompatibleText = (name = INCOMPATIBLE.name): string => en.reasonIncompatibleVersion
  .replace('{plugin}', `${name}@2.0.0`).replace('{runtime}', '0.1.0').replace('{requirements}', '@deepseek-ai/dsh ^0.2.0, @deepseek-ai/dsh-core ^0.2.0')
const MIRROR = 'https://registry.npmmirror.com/'
const OFFICIAL = 'https://registry.npmjs.org/'

/** The registries the Host asks: pnpm's own first, which names npm's own registry, then the mirror. */
const REGISTRIES = { registry: null, fallbackRegistries: [MIRROR], resolved: OFFICIAL }

/** pnpm's own registry as the options label it: by npm's own name once read, the neutral default name until then. */
const OFFICIAL_OPTION = `${en.registryOfficial} registry.npmjs.org`
const UNREAD_OPTION = `${en.registryDefault} registry.npmjs.org`
const MIRROR_OPTION = `${en.registryNpmmirror} registry.npmmirror.com`

const IDLE_INSTALL: InstallState = {
  open: false, spec: '', registries: null, registry: { kind: 'offered', registry: null }, registryOpen: false, registryError: false, attempts: null,
  phase: 'idle', inputError: null, subject: null, runs: [], detailsOpen: false, logPath: null,
  installed: null, installedVersion: null, restartRequired: false, failure: null, approvedBuilds: [], enabling: false,
}

const READY: PluginManagerState = {
  status: 'ready',
  refreshStatus: 'idle',
  refreshProgress: null,
  packages: [],
  busy: [],
  notice: null,
  install: IDLE_INSTALL,
  versions: {},
  update: null,
  confirm: null,
  highlight: null,
}

/**
 * Slot entries a test supplies: what each slot cell renders, by `<slot>:<cell>`
 * (a list slot's cell is empty), the view asked for — `detail` for a detail
 * contribution — and the owner props.
 */
type SlotBodies = Record<string, (view: 'summary' | 'page' | 'activation' | 'detail' | 'add' | 'tab', owner: unknown, form?: ConfigPageForm) => ReactNode>

/** The subject a detail contribution was rendered with. */
function subjectOf(owner: unknown): PluginsSubject | undefined {
  return typeof owner === 'object' && owner !== null && 'subject' in owner ? (owner as PluginDetailProps).subject : undefined
}

const NO_CONFIG: ConfigLedger = { items: [], itemControls: new Set(), bundles: new Set(), rows: new Set(), sections: [] }

function renderTab(
  state: Partial<PluginManagerState> = {}, config: Partial<ConfigLedger> = {},
  bodies: SlotBodies = {}, forms: Record<string, ConfigPageForm> = {}, tabs: readonly PluginTab[] = [],
  sections: readonly ContributedSection[] = [],
) {
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose() })
  const locale = new LocaleRuntime(ctx)
  locale.setLocale('en')
  const resolveText: PluginManagerPageProps['resolveText'] = text => locale.resolveText(text)
  const store = createSnapshotStore<PluginManagerState>({ ...READY, ...state })
  const inferredItemControls = new Set(Object.keys(bodies)
    .filter(key => key.startsWith('plugins.item.control:'))
    .map(key => key.slice('plugins.item.control:'.length)))
  const ledger = createSnapshotStore<ConfigLedger>({
    ...NO_CONFIG,
    ...(inferredItemControls.size > 0 ? { itemControls: inferredItemControls } : {}),
    ...config,
  })
  const tabLedger = createSnapshotStore<readonly PluginTab[]>(tabs)
  const sectionLedger = createSnapshotStore<readonly ContributedSection[]>(sections)
  const bundleDetails = createSnapshotStore<BundleDetailsState>({})
  const clientSync = createSnapshotStore<ClientEntryState>({ syncing: false, failures: [] })
  const mineCompact = createSnapshotStore(false)
  const theme = createSnapshotStore(themeSnapshot())
  const retryClient = vi.fn()
  const actions = {
    ensure: vi.fn(),
    refresh: vi.fn(),
    openInstall: vi.fn(),
    installFrom: vi.fn(),
    closeInstall: vi.fn(),
    editInstallSpec: vi.fn(),
    runInstall: vi.fn(),
    update: vi.fn(),
    cancelInstall: vi.fn(),
    reconcileInstall: vi.fn(),
    toggleInstallDetails: vi.fn(),
    toggleRegistryOptions: vi.fn(),
    chooseRegistry: vi.fn(),
    changeRegistry: vi.fn(),
    useGithubMirror: vi.fn(),
    approveBuildsAndRetry: vi.fn(),
    enableInstalled: vi.fn(),
    clearHighlight: vi.fn(),
    setEnabled: vi.fn(),
    uninstall: vi.fn(),
    confirm: vi.fn(),
    cancelConfirm: vi.fn(),
    setRowEnabled: vi.fn(),
    dismissNotice: vi.fn(),
    checkVersions: vi.fn(),
    ensureVersions: vi.fn(),
    openUpdate: vi.fn(),
    openGitUpdate: vi.fn(),
    runUpdate: vi.fn(),
    approveUpdateBuildsAndRetry: vi.fn(),
    closeUpdate: vi.fn(),
    toggleUpdateOutput: vi.fn(),
    loadDetail: vi.fn(),
    retryDetail: vi.fn(),
    detailImage: vi.fn((name: string, document: string, destination: string, _fromNpm: boolean): string | undefined =>
      `https://dsh.example/api/plugin-manager/detail-file?bundle=${name}&document=${document}&path=${destination}`),
  }
  const unusedStandardHook = (): never => { throw new Error('Plugin manager fixture does not provide global state') }
  const useMineCompact = bindSnapshotSelector(mineCompact)
  const standard = {
    usePanelInfo: unusedStandardHook,
    useWorkspaces: unusedStandardHook,
    useSessions: unusedStandardHook,
    useSessionStatus: unusedStandardHook,
    useSessionRetainInfo: unusedStandardHook,
    useResource: unusedStandardHook,
    ...allowAllAccess,
    useContextMenu: contextMenuHook(),
    ...responsiveHooks({ portal: Portal }),
    useMediaQuery: (query: string) => {
      const compact = useMineCompact(value => value)
      return query === '(max-width: 767px)' ? compact : false
    },
    useTheme: bindSnapshotSelector(theme),
  }
  const navigation = createNavigationStore().create()
  const props: PluginManagerPageProps = {
    useStore: bindSnapshotSelector(navigation), actions: navigation.actions,
    ...standard,
    t,
    resolveText,
    ...actions,
    useClientSync: bindSnapshotSelector(clientSync),
    retryClient,
    usePluginManager: bindSnapshotSelector(store),
    useConfigLedger: bindSnapshotSelector(ledger),
    usePluginTabs: bindSnapshotSelector(tabLedger),
    useSections: bindSnapshotSelector(sectionLedger),
    useBundleDetails: bindSnapshotSelector(bundleDetails),
    useLocale: bindSnapshotSelector(createSnapshotStore<LocaleSnapshot>({ active: 'en', locales: [], revision: 0 })),
    useConfigurations: bindSnapshotSelector(createSnapshotStore<SettingsMirrorSnapshot>({
      status: 'ready', error: null,
      view: { writable: true, hasDocument: true, namespaces: Object.keys(forms).map(ns => ({
        ns, schema: {}, value: {}, applies: 'live' as const, secrets: [], revision: 0, autoGenerate: true,
      })) },
    })),
    configForm: <T,>(id: string): ConfigForm<T> => {
      const stub = stubConfigForm<T>()
      stub.publish(forms[id]!.state as ConfigFormSnapshot<T>)
      return { ...stub.scope, mutate: forms[id]!.mutate }
    },
    renderFactorySlot: ((name: string, factoryProps: SettingsSectionViewProps) => {
      if (name !== 'settings.section.view') throw new Error(`Plugin manager fixture renders no Factory ${name}`)
      return bodies[`settings.section:${factoryProps.id}`]?.('page', { close: factoryProps.close }) ?? null
    }) as PluginManagerPageProps['renderFactorySlot'],
    renderSlot: (name, owner, opts) => {
      const body = bodies[`${name}:${opts?.only ?? opts?.entryKey ?? ''}`]
      if (body === undefined) return null
      if (name === 'plugins.bundle.activation' || name === 'plugins.item.control') return body('activation', owner)
      if (name === 'plugins.add.actions') return body('add', owner)
      if (name === 'plugins.tab') return body('tab', owner)
      if (name === 'plugins.section.detail' || name === 'plugins.bundle.settings') return body('detail', owner)
      if (name.startsWith('plugins.detail.')) return body('detail', owner)
      if (!('view' in owner) || (owner.view !== 'summary' && owner.view !== 'page')) {
        throw new Error('Plugin configuration fixture requires a summary or page view')
      }
      return body(owner.view, owner, 'form' in owner ? owner.form as ConfigPageForm | undefined : undefined)
    },
  }
  let showPage = true
  let currentT = t
  const contents = () => (
    h(Fragment, null, [showPage ? h(PluginManagerPage, { ...props, t: currentT }) : null, h(PluginRefreshToast, { usePluginManager: props.usePluginManager, dismissNotice: actions.dismissNotice, t: currentT })])
  )
  const { rerender, unmount } = render(contents())
  return {
    navigation,
    setTabs: async (next: readonly PluginTab[]) => { await act(() => { tabLedger.set(next) }) },
    setSections: async (next: readonly ContributedSection[]) => { await act(() => { sectionLedger.set(next) }) },
    hidePage: async () => { showPage = false; await act(() => rerender(contents())) },
    showPage: async () => { showPage = true; await act(() => rerender(contents())) },
    props,
    unmount,
    store,
    actions,
    set: async (next: Partial<PluginManagerState>) => { await act(() => { store.set({ ...store.getSnapshot(), ...next }) }) },
    setDetails: async (next: BundleDetailsState) => { await act(() => { bundleDetails.set(next) }) },
    setMineCompact: async (next: boolean) => { await act(() => { mineCompact.set(next) }) },
    setColorScheme: async (colorScheme: 'light' | 'dark') => { await act(() => { theme.set(themeSnapshot({ colorScheme })) }) },
    setClientSync: async (next: ClientEntryState) => { await act(() => { clientSync.set(next) }) },
    retryClient,
    setLanguage: async (dict: typeof en) => {
      locale.setLocale(dict === zh ? 'zh' : 'en')
      currentT = translate(dict)
      await act(() => rerender(contents()))
    },
  }
}

/** Open the selected package's secondary actions and return its uninstall item. */
async function uninstallMenu(detail: HTMLElement, dict = en): Promise<HTMLElement> {
  const trigger = within(detail).getByRole('button', { name: dict.moreAction })
  if (trigger.getAttribute('aria-expanded') !== 'true') await fireEvent.click(trigger)
  return screen.getByRole('menuitem', { name: dict.uninstall })
}

describe('PluginManagerPage', async () => {
  for (const dictionary of [en, zh]) {
    for (const enabled of [false, true]) {
      it.each(['incompatible-version', 'unsupported-platform', 'not-bundle', 'operation-error'] as const)(
        `offers direct uninstall for an external %s package with saved selection ${enabled}`, async (code) => {
          const name = 'dsh-broken-external'
          const { actions, setLanguage, set } = renderTab({ packages: [pkg({ name, enabled, error: { code } })] })
          await setLanguage(dictionary)
          await fireEvent.click(screen.getByRole('button', { name }))
          const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
          const uninstall = within(detail).getByRole('button', { name: dictionary.uninstallLabel.replace('{name}', name) })
          expect(within(detail).queryByRole('button', { name: dictionary.moreAction })).toBeNull()
          const toggle = within(detail).queryByRole('switch', { name: dictionary.enableToggle.replace('{name}', name) })
          if (enabled) {
            expect(toggle).toHaveProperty('disabled', false)
            await fireEvent.click(toggle as HTMLElement)
            expect(actions.setEnabled).toHaveBeenCalledExactlyOnceWith(name, false)
          } else expect(toggle).toBeNull()
          await fireEvent.click(uninstall)
          expect(actions.uninstall).toHaveBeenCalledExactlyOnceWith(name)
          await set({ busy: [name] })
          expect(uninstall).toHaveProperty('disabled', true)
          expect(uninstall.getAttribute('aria-busy')).toBe('true')
        },
      )
    }
  }

  it.each([en, zh])('shows an incompatible protected package without removal advice or a removal entry', async (dictionary) => {
    const name = 'protected-bundle'
    const { setLanguage } = renderTab({ packages: [pkg({ name, removable: false, enabled: false,
      readOnlyReason: 'management-required', error: { code: 'incompatible-version', incompatible: [INCOMPATIBLE] } })] })
    await setLanguage(dictionary)
    await fireEvent.click(screen.getByRole('button', { name }))
    const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
    expect(within(detail).getByRole('switch')).toHaveProperty('disabled', true)
    expect(within(detail).queryByRole('button', { name: dictionary.moreAction })).toBeNull()
    expect(within(detail).queryByRole('button', { name: dictionary.uninstallLabel.replace('{name}', name) })).toBeNull()
    expect(within(detail).queryByText(dictionary.reasonManagementRequired)).toBeNull()
    expect(detail.textContent).not.toContain(dictionary.reasonIncompatibleInstalled)
    expect(detail.textContent).toContain('@deepseek-ai/dsh-core ^0.2.0')
  })

  it.each([
    { official: true },
    { availability: 'installation' as const },
    { readOnlyReason: 'management-required' as const },
    { readOnlyReason: 'unaddressable' as const },
    { removable: false },
    { availability: 'missing' as const, installTarget: { spec: 'fixture@1.0.0', version: '1.0.0' } },
  ])('retains the existing controls for an excluded error package: %j', async (override) => {
    const name = 'dsh-error-excluded'
    renderTab({ packages: [pkg({ name, enabled: false, error: { code: 'operation-error' }, ...override })] })
    await fireEvent.click(screen.getByRole('button', { name }))
    const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
    expect(within(detail).queryByRole('button', { name: en.uninstallLabel.replace('{name}', name) })).toBeNull()
    expect(within(detail).getByRole('switch', { name: en.enableToggle.replace('{name}', name) })).toBeTruthy()
    if (override.removable === false || override.readOnlyReason !== undefined) {
      expect(within(detail).queryByRole('button', { name: en.moreAction })).toBeNull()
    } else expect(within(detail).getByRole('button', { name: en.moreAction })).toBeTruthy()
  })

  it('keeps sync diagnostics collapsed below the list and retries the failed entries', async () => {
    const { setClientSync, retryClient } = renderTab({ status: 'unavailable', packages: [] })
    expect(document.querySelector('[data-client-sync-failure]')).toBeNull()
    await setClientSync({ syncing: true, failures: [{ id: '@fixture/live', message: 'download failed' }] })
    const notice = document.querySelector('[data-client-sync-failure]') as HTMLElement
    expect(notice.closest('[data-plugin-scroll-list]')).not.toBeNull()
    expect(within(notice).getByRole('alert').textContent).toBe(en.clientSyncSummary)
    expect(within(notice).queryByRole('listitem')).toBeNull()
    await fireEvent.click(within(notice).getByRole('button', { name: en.clientSyncSummary }))
    expect(within(notice).getByText(en.clientSyncFailed)).toBeTruthy()
    expect([...within(notice).getByRole('listitem').children].map(part => part.textContent)).toEqual(['@fixture/live', 'download failed'])
    const retry = within(notice).getByRole('button', { name: en.clientSyncRetry })
    expect(within(notice).getByRole('listitem').compareDocumentPosition(retry) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect((retry as HTMLButtonElement).disabled).toBe(true)
    await setClientSync({ syncing: false, failures: [{ id: '@fixture/live', message: 'download failed' }] })
    await fireEvent.click(retry)
    expect(retryClient).toHaveBeenCalledOnce()
    await setClientSync({ syncing: true, failures: [] })
    expect(retry.getAttribute('aria-busy')).toBe('true')
    expect(retry.querySelector('[data-state="ongoing"]')).not.toBeNull()
    expect(within(notice).getByText('download failed')).toBeTruthy()
    await fireEvent.click(retry)
    expect(retryClient).toHaveBeenCalledOnce()
    await setClientSync({ syncing: false, failures: [{ id: '@fixture/live', message: 'still offline' }] })
    expect(within(notice).getByText('still offline')).toBeTruthy()
    expect(retry).toHaveProperty('disabled', true)
    await setClientSync({ syncing: false, failures: [] })
    expect(document.querySelector('[data-client-sync-failure]')).toBeNull()
  })

  it('shows no tabs without contributions, and switches between Installed and a contributed tab', async () => {
    const { actions, navigation, setTabs } = renderTab({ packages: [pkg()] }, {}, {
      'plugins.tab:discover': (_view, owner) => {
        const tab = owner as PluginTabProps
        return (
          h(Fragment, null, [h("button", { type: "button", onClick: () => { tab.install({ spec: 'dsh-a@1.0.0', registry: 'https://r.example/', title: 'Alpha', version: '1.0.0' }) } }, ["Discover install"]), h("button", { type: "button", onClick: () => { tab.update({ packageName: 'dsh-a', version: '1.1.0', spec: 'git+https://git.example/o/a.git#bbbbbbb' }) } }, ["Discover update"]), h("button", { type: "button", onClick: () => { tab.openPackage('dsh-better-sidebar') } }, ["Discover open"])])
        )
      },
    })
    expect(screen.queryByRole('tablist', { name: en.tabsLabel })).toBeNull()
    await setTabs([{ id: 'discover', label: 'Discover' }])
    expect(screen.getByRole('tab', { name: en.installedTab }).getAttribute('aria-selected')).toBe('true')
    // The tabs stay in the pinned page head with the title; the tab panel scrolls in the page body.
    expect(screen.getByRole('tablist', { name: en.tabsLabel }).closest('header')?.closest('[data-plugin-bar]')).not.toBeNull()
    expect(document.querySelector('[data-mine-group="installed"]')).not.toBeNull()
    await fireEvent.click(screen.getByRole('tab', { name: 'Discover' }))
    expect(navigation.getSnapshot().tab).toBe('discover')
    expect(screen.getByRole('tabpanel', { name: 'Discover' }).getAttribute('aria-labelledby')).toBe(screen.getByRole('tab', { name: 'Discover' }).id)
    expect(screen.getByRole('tabpanel', { name: 'Discover' }).closest('[data-plugin-body]')).not.toBeNull()
    expect(document.querySelector('[data-mine-group="installed"]')).toBeNull()
    expect(screen.queryByRole('button', { name: en.refresh })).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: 'Discover install' }))
    expect(actions.installFrom).toHaveBeenCalledWith({ spec: 'dsh-a@1.0.0', registry: 'https://r.example/', title: 'Alpha', version: '1.0.0' })
    await fireEvent.click(screen.getByRole('button', { name: 'Discover update' }))
    expect(actions.openGitUpdate).toHaveBeenCalledWith({ packageName: 'dsh-a', version: '1.1.0', spec: 'git+https://git.example/o/a.git#bbbbbbb' })
    await fireEvent.click(screen.getByRole('button', { name: 'Discover open' }))
    expect(navigation.getSnapshot()).toEqual({
      tab: 'installed',
      view: { kind: 'package', name: 'dsh-better-sidebar', returnTab: 'discover' },
      detailTabs: { 'dsh-better-sidebar': 'settings' },
      expandedGroups: [],
      navScrollTop: 0,
      detailScrollTop: 0,
      sidebarWidth: null,
    })
    expect(document.querySelector('[data-plugin-detail="dsh-better-sidebar"]')).not.toBeNull()
    // The return breadcrumb in detail returns directly to the tab that opened the package.
    expect(screen.getByRole('tablist', { name: en.tabsLabel })).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: en.backToList }))
    expect(navigation.getSnapshot()).toMatchObject({ tab: 'discover', view: { kind: 'list' } })
    expect(screen.getByRole('tab', { name: 'Discover' }).getAttribute('aria-selected')).toBe('true')
    // A contributed tab that leaves the ledger falls back to Installed.
    await act(() => { navigation.actions.setView({ kind: 'list' }); navigation.actions.setTab('discover') })
    await setTabs([])
    expect(document.querySelector('[data-mine-group="installed"]')).not.toBeNull()
    expect(navigation.getSnapshot().tab).toBe('installed')
    // A contributed tab that returns can be selected again.
    await setTabs([{ id: 'discover', label: 'Discover' }])
    await fireEvent.click(screen.getByRole('tab', { name: 'Discover' }))
    expect(screen.getByRole('tabpanel', { name: 'Discover' })).toBeTruthy()
  })

  it('marks the bundle an install enabled without leaving a contributed tab', async () => {
    const { navigation, set } = renderTab({ packages: [pkg()] }, {}, {}, {}, [{ id: 'discover', label: 'Discover' }])
    await fireEvent.click(screen.getByRole('tab', { name: 'Discover' }))
    expect(screen.getByRole('tabpanel', { name: 'Discover' })).toBeTruthy()
    // Enable now publishes the new bundle's mark; the mark scrolls to a visible card and selects no page.
    await set({ highlight: 'dsh-better-sidebar' })
    expect(navigation.getSnapshot().tab).toBe('discover')
    expect(screen.getByRole('tabpanel', { name: 'Discover' })).toBeTruthy()
  })

  it('keeps the header controls in the scrolling page without remounting them', async () => {
    const { setTabs, hidePage } = renderTab({ packages: [pkg()] })
    const bar = document.querySelector('[data-plugin-bar]')
    const body = document.querySelector('[data-plugin-body]')!
    const refresh = screen.getByRole('button', { name: en.refresh })
    expect(bar?.parentElement).toBe(body)
    await setTabs([{ id: 'discover', label: 'Discover' }])
    expect(screen.getByRole('tablist', { name: en.tabsLabel }).closest('header')?.closest('[data-plugin-bar]')).toBe(bar)
    await act(() => { body.scrollTop = 160; domFireEvent.scroll(body) })
    expect(screen.getByRole('button', { name: en.refresh })).toBe(refresh)
    await hidePage()
    expect(document.querySelector('[data-plugin-bar]')).toBeNull()
  })

  it('keeps the Installed tab panel through loading and folded extensions inside the workspace, and returns a bundle opened from Discover to Discover', async () => {
    const pinned = '@deepseek-ai/dsh-experimental-voice-input-bundle'
    const inspector = '@deepseek-ai/dsh-experimental-inspector-profile'
    const { navigation, set } = renderTab({ status: 'loading', packages: [] }, {}, {
      'plugins.tab:discover': (_view, owner) => (
        h("button", { type: "button", onClick: () => { (owner as PluginTabProps).openPackage(inspector) } }, ["Discover open"])
      ),
    }, {}, [{ id: 'discover', label: 'Discover' }])
    const installed = screen.getByRole('tab', { name: en.installedTab })
    expect(document.getElementById(installed.getAttribute('aria-controls') as string)?.getAttribute('role')).toBe('tabpanel')
    await set({ status: 'ready', packages: [] })
    expect(screen.getByRole('tabpanel', { name: en.installedTab }).textContent).toBe(en.empty)
    await set({
      packages: [
        pkg({ name: pinned, official: true, optional: true, installed: false, enabled: false }),
        pkg({ name: inspector, official: true, optional: true, installed: false, enabled: false }),
      ],
    })
    const experimental = document.querySelector('[data-mine-group="experimental"]') as HTMLElement
    expect(within(experimental).queryByRole('button', { name: inspector })).toBeNull()
    await fireEvent.click(within(experimental).getByRole('button', { name: en.mineExpandMore.replace('{count}', '1') }))
    expect(within(experimental).getByRole('button', { name: inspector })).toBeTruthy()
    await fireEvent.click(screen.getByRole('tab', { name: 'Discover' }))
    await fireEvent.click(screen.getByRole('button', { name: 'Discover open' }))
    expect(document.querySelector(`[data-plugin-detail="${inspector}"]`)).not.toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: en.backToList }))
    expect(navigation.getSnapshot()).toMatchObject({ tab: 'discover', view: { kind: 'list' } })
  })

  it('keeps the opening tab through a row page opened from a bundle page', async () => {
    const { navigation, setTabs } = renderTab({ packages: [pkg({ rows: [row()] })] }, { rows: new Set(['dsh-better-sidebar#sidebar']) }, {
      'plugins.tab:discover': (_view, owner) => (
        h("button", { type: "button", onClick: () => { (owner as PluginTabProps).openPackage('dsh-better-sidebar') } }, ["Discover open"])
      ),
      'plugins.row.config:dsh-better-sidebar#sidebar': view => view === 'summary' ? 'Config summary' : h("form", { "aria-label": "row settings" }),
    }, {}, [{ id: 'discover', label: 'Discover' }])
    await fireEvent.click(screen.getByRole('tab', { name: 'Discover' }))
    await fireEvent.click(screen.getByRole('button', { name: 'Discover open' }))
    await fireEvent.click(screen.getByRole('button', { name: en.configureRow.replace('{name}', 'dsh-better-sidebar') }))
    expect(navigation.getSnapshot().view).toEqual({ kind: 'row', name: 'dsh-better-sidebar', rowId: 'sidebar', returnTab: 'discover' })
    await fireEvent.click(screen.getByRole('button', { name: en.backToPackage.replace('{name}', 'dsh-better-sidebar') }))
    expect(navigation.getSnapshot().view).toEqual({ kind: 'package', name: 'dsh-better-sidebar', returnTab: 'discover' })
    await fireEvent.click(screen.getByRole('button', { name: en.backToList }))
    expect(navigation.getSnapshot()).toMatchObject({ tab: 'discover', view: { kind: 'list' } })
    // A calling tab that left the ledger while the page was open falls back to Installed.
    await fireEvent.click(screen.getByRole('button', { name: 'Discover open' }))
    await setTabs([])
    await fireEvent.click(screen.getByRole('button', { name: en.backToList }))
    expect(navigation.getSnapshot().tab).toBe('installed')
    expect(document.querySelector('[data-mine-group="installed"]')).not.toBeNull()
  })

  it('shows a contributed tab\'s own page under a crumb that names the tab, in place of the header and tabs', async () => {
    const { navigation, setTabs } = renderTab({ packages: [pkg()] }, {}, {
      'plugins.tab:connectors': (_view, owner) => {
        const tab = owner as PluginTabProps
        return tab.page === undefined
          ? h("button", { type: "button", onClick: () => { tab.openPage('new') } }, ["Add server"])
          : h("button", { type: "button", onClick: () => { tab.closePage() } }, ["Save ", tab.page])
      },
      'plugins.tab:discover': () => 'Discover list',
    }, {}, [{ id: 'connectors', label: 'Connectors' }, { id: 'discover', label: 'Discover' }])
    await fireEvent.click(screen.getByRole('tab', { name: 'Connectors' }))
    await fireEvent.click(screen.getByRole('button', { name: 'Add server' }))
    expect(navigation.getSnapshot()).toMatchObject({ tab: 'connectors', view: { kind: 'tabPage', tab: 'connectors', page: 'new' } })
    // The entry stays and receives its key; the page's title, toolbar, and tabs give way to the crumb.
    expect(screen.getByRole('button', { name: 'Save new' })).toBeTruthy()
    expect(document.querySelector('[data-plugin-bar]')).toBeNull()
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryByRole('tabpanel')).toBeNull()
    const crumb = screen.getByRole('button', { name: en.backToPackage.replace('{name}', 'Connectors') })
    expect(crumb.textContent).toBe('Connectors')
    expect(crumb.parentElement?.hasAttribute('data-window-drag')).toBe(true)
    expect(crumb.parentElement?.children).toHaveLength(1)
    await fireEvent.click(crumb)
    expect(navigation.getSnapshot()).toMatchObject({ tab: 'connectors', view: { kind: 'list' } })
    expect(screen.getByRole('heading', { name: en.title, level: 1 })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Connectors' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('tabpanel', { name: 'Connectors' })).toBeTruthy()
    // The entry closes its page itself, as after a save.
    await fireEvent.click(screen.getByRole('button', { name: 'Add server' }))
    await fireEvent.click(screen.getByRole('button', { name: 'Save new' }))
    expect(navigation.getSnapshot()).toMatchObject({ tab: 'connectors', view: { kind: 'list' } })
    expect(screen.getByRole('tabpanel', { name: 'Connectors' })).toBeTruthy()
    // A page shows only on the tab that opened it.
    await act(() => { navigation.actions.setView({ kind: 'tabPage', tab: 'connectors', page: 'new' }); navigation.actions.setTab('discover') })
    expect(screen.getByRole('tabpanel', { name: 'Discover' }).textContent).toBe('Discover list')
    expect(screen.getByRole('heading', { name: en.title, level: 1 })).toBeTruthy()
    // A tab that leaves the ledger while its page is open falls back to Installed and its list.
    await act(() => { navigation.actions.setTab('connectors') })
    expect(screen.getByRole('button', { name: 'Save new' })).toBeTruthy()
    await setTabs([{ id: 'discover', label: 'Discover' }])
    expect(navigation.getSnapshot().tab).toBe('installed')
    expect(screen.getByRole('tabpanel', { name: en.installedTab })).toBeTruthy()
    expect(document.querySelector('[data-mine-group="installed"]')).not.toBeNull()
  })

  it('closes a contributed tab\'s own page when the tab opens a bundle\'s page, whose back button returns to the tab\'s main content', async () => {
    const { navigation } = renderTab({ packages: [pkg()] }, {}, {
      'plugins.tab:connectors': (_view, owner) => {
        const tab = owner as PluginTabProps
        return tab.page === undefined
          ? h("button", { type: "button", onClick: () => { tab.openPage('new') } }, ["Add server"])
          : h("button", { type: "button", onClick: () => { tab.openPackage('dsh-better-sidebar') } }, ["Open bundle"])
      },
    }, {}, [{ id: 'connectors', label: 'Connectors' }])
    await fireEvent.click(screen.getByRole('tab', { name: 'Connectors' }))
    await fireEvent.click(screen.getByRole('button', { name: 'Add server' }))
    await fireEvent.click(screen.getByRole('button', { name: 'Open bundle' }))
    expect(document.querySelector('[data-plugin-detail="dsh-better-sidebar"]')).not.toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: en.backToList }))
    expect(navigation.getSnapshot()).toMatchObject({ tab: 'connectors', view: { kind: 'list' } })
    expect(screen.getByRole('button', { name: 'Add server' })).toBeTruthy()
  })

  it('shows a confirmed version by name above its spec, as a check and a refusal with retry, without the spec form or another registry', async () => {
    const confirmed: InstallState = { ...IDLE_INSTALL, open: true, spec: 'dsh-a@1.0.0', confirmed: { title: 'Alpha', version: '1.0.0' }, registries: REGISTRIES }
    const { actions, set } = renderTab({ install: { ...confirmed, phase: 'checking' } })
    const dialog = screen.getByRole('dialog', { name: en.installConfirmedTitle })
    expect([...dialog.querySelectorAll('[data-install-subject] p')].map(line => line.textContent))
      .toEqual(['Alpha', en.installVersion.replace('{version}', '1.0.0'), 'dsh-a@1.0.0'])
    expect(screen.getByRole('status').textContent).toBe(en.installChecking)
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button', { name: en.retry })).toBeNull()
    await set({ install: { ...confirmed, inputError: { problem: 'not-found', reason: 'dsh-a' } } })
    expect(screen.getByRole('dialog', { name: en.installConfirmedRefused })).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toBe(en.installProblemNotFound.replace('{reason}', 'dsh-a'))
    await fireEvent.click(screen.getByRole('button', { name: en.retry }))
    expect(actions.runInstall).toHaveBeenCalledOnce()
    await set({ install: { ...confirmed, inputError: { problem: 'network', reason: 'r', registries: [null, MIRROR] } } })
    expect(screen.getByRole('alert').textContent).toMatch(/^No registry could be reached/)
    await set({ install: { ...confirmed, registries: null, inputError: { problem: 'not-found', reason: 'dsh-a' } } })
    expect(screen.getByRole('alert')).toBeTruthy()
    await set({ install: confirmed })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('dialog', { name: en.installConfirmedTitle })).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: en.installRun }))
    expect(actions.runInstall).toHaveBeenCalledTimes(2)
    await fireEvent.click(screen.getAllByRole('button', { name: en.close }).at(-1)!)
    expect(actions.closeInstall).toHaveBeenCalled()
    await set({
      install: {
        ...confirmed, phase: 'failed', subject: { spec: 'dsh-a@1.0.0', status: 'accepted', kind: 'registry', bundle: true, registry: null },
        failure: { reason: 'failed', kind: 'network', failedAt: 'registry' },
      },
    })
    expect(screen.queryByRole('button', { name: en.installChangeRegistry })).toBeNull()
    // No edit to return to after a failure, and no GitHub mirror recovery, which reopens the spec form.
    expect(screen.queryByRole('button', { name: en.installEditAria })).toBeNull()
    await set({
      install: {
        ...confirmed, phase: 'failed',
        subject: { spec: 'git+https://github.com/o/r.git#abc', status: 'accepted', kind: 'git', bundle: null, registry: null, host: 'github.com' },
        failure: { reason: 'failed', kind: 'network', failedAt: 'spec-host' },
      },
    })
    expect(screen.getByText(en.installFailedTitle)).toBeTruthy()
    expect(screen.queryByRole('button', { name: en.installUseGithubMirror })).toBeNull()
    // A Git spec checks without a name or version; the confirmed name and version head the card, above the spec.
    expect([...document.querySelectorAll('[data-install-subject] p')].map(line => line.textContent))
      .toEqual(['Alpha', en.installSubjectGit, en.installVersion.replace('{version}', '1.0.0'), 'git+https://github.com/o/r.git#abc'])
    await set({
      install: {
        ...confirmed, phase: 'running', requestId: 'r' as never,
        subject: { spec: 'dsh-a@1.0.0', status: 'accepted', kind: 'registry', bundle: true, registry: null },
      },
    })
    await fireEvent.click(screen.getByRole('button', { name: en.cancel }))
    expect(actions.cancelInstall).toHaveBeenCalledOnce()
  })

  it('opens the add-plugin menu with ArrowDown and returns focus to its trigger on Escape', async () => {
    const { actions } = renderTab({}, {}, {
      'plugins.add.actions:': (_view, owner) => h(MenuItemButton, { onSelect: () => { (owner as PluginAddActionsProps).onDismiss() } }, ["Create a plugin"]),
    })
    const add = screen.getByRole('button', { name: en.chooseAddMethod })
    add.focus()
    expect(await fireEvent.keyDown(add, { key: 'Tab' })).toBe(true)
    expect(screen.queryByRole('menu')).toBeNull()
    await fireEvent.keyDown(add, { key: 'ArrowDown' })
    const install = screen.getByRole('menuitem', { name: new RegExp(en.installExisting) })
    const create = screen.getByRole('menuitem', { name: 'Create a plugin' })
    expect(screen.getAllByRole('menuitem')).toEqual([install, create])
    expect(document.activeElement).toBe(install)
    await fireEvent.keyDown(install, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(create)
    await fireEvent.keyDown(create, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(add)
    expect(actions.openInstall).not.toHaveBeenCalled()
  })

  it('opens the existing install dialog from the menu and keeps focus on its input', async () => {
    const b = renderTab()
    b.actions.openInstall.mockImplementation(async () => {
      await b.set({ install: { ...IDLE_INSTALL, open: true } })
    })
    const add = screen.getByRole('button', { name: en.chooseAddMethod })
    add.focus()
    await fireEvent.click(add)
    expect(b.actions.openInstall).not.toHaveBeenCalled()
    await act(async () => {
      await fireEvent.click(screen.getByRole('menuitem', { name: new RegExp(en.installExisting) }))
    })
    expect(b.actions.openInstall).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: en.installSpecLabel }))
  })

  it('keeps primary installation and mouse-selected creation on separate buttons', async () => {
    const createPlugin = vi.fn()
    const { actions } = renderTab({}, {}, {
      'plugins.add.actions:': (_view, owner) => h(MenuItemButton, { onSelect: () => {
        (owner as PluginAddActionsProps).onDismiss()
        createPlugin()
      } }, [h("span", null, ["Create a plugin"]), h("span", null, ["Describe it to the agent"])]),
    })
    const add = screen.getByRole('button', { name: en.addPlugin })
    const more = screen.getByRole('button', { name: en.chooseAddMethod })
    expect(add.getAttribute('aria-haspopup')).toBeNull()
    expect(more.getAttribute('aria-haspopup')).toBe('menu')
    await fireEvent.pointerDown(add, { pointerType: 'mouse', button: 0 })
    await fireEvent.pointerUp(add, { pointerType: 'mouse', button: 0 })
    await fireEvent.click(add)
    expect(actions.openInstall).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).toBeNull()
    actions.openInstall.mockClear()
    for (const label of ['Create a plugin', 'Describe it to the agent']) {
      await fireEvent.pointerDown(more, { pointerType: 'mouse', button: 0 })
      await fireEvent.pointerUp(more, { pointerType: 'mouse', button: 0 })
      await fireEvent.click(more)
      expect(more.getAttribute('aria-expanded')).toBe('true')
      expect(actions.openInstall).not.toHaveBeenCalled()
      const target = screen.getByText(label)
      await fireEvent.pointerDown(target, { pointerType: 'mouse', button: 0 })
      await fireEvent.pointerUp(target, { pointerType: 'mouse', button: 0 })
      await fireEvent.click(target)
      expect(screen.queryByRole('menu')).toBeNull()
      expect(more.getAttribute('aria-expanded')).toBe('false')
      expect(actions.openInstall).not.toHaveBeenCalled()
    }
    expect(createPlugin).toHaveBeenCalledTimes(2)
    await fireEvent.click(more)
    const install = screen.getByText(en.installExisting)
    await fireEvent.pointerDown(install, { pointerType: 'mouse', button: 0 })
    await fireEvent.pointerUp(install, { pointerType: 'mouse', button: 0 })
    await fireEvent.click(install)
    expect(actions.openInstall).toHaveBeenCalledOnce()
    expect(createPlugin).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('opens the requested bundle after its inventory arrives and falls back when it is absent', async () => {
    const b = renderTab({ status: 'loading' })
    await act(() => { b.navigation.actions.setView({ kind: 'package', name: 'dsh-better-sidebar' }) })
    await b.set({ status: 'ready', packages: [pkg()] })
    expect(document.querySelector('[data-plugin-detail="dsh-better-sidebar"]')).not.toBeNull()
    await act(() => { b.navigation.actions.setView({ kind: 'package', name: 'missing' }) })
    expect(document.querySelector('[data-plugin-detail]')).toBeNull()
    expect(document.querySelector('[data-plugin-package="dsh-better-sidebar"]')).not.toBeNull()
  })

  it('shows a bundle\'s detail document in the overview tab and its failures with a retry', async () => {
    const b = renderTab({ packages: [pkg()] })
    await act(() => { b.navigation.actions.setView({ kind: 'package', name: 'dsh-better-sidebar' }) })
    expect(b.actions.loadDetail).toHaveBeenCalledWith('dsh-better-sidebar', '0.16.0', 'en', false)
    // Before an Overview document arrives, Settings is already shown without waiting for Overview.
    expect(screen.getByRole('tab', { name: en.unifiedSettings }).getAttribute('aria-selected')).toBe('true')
    expect(screen.queryByRole('tab', { name: en.unifiedOverview })).toBeNull()
    const key = bundleDetailKey('dsh-better-sidebar', '0.16.0', 'en')
    await b.setDetails({ [key]: { status: 'ready', detail: { status: 'found', origin: 'locale', path: 'guide/DETAIL.md', markdown: '# Sidebar\n\n![shot](img/a.png)' } } })
    expect(screen.getByRole('tab', { name: en.unifiedSettings }).getAttribute('aria-selected')).toBe('true')
    await fireEvent.click(screen.getByRole('tab', { name: en.unifiedOverview }))
    const sections = [...document.querySelectorAll('[data-plugin-detail="dsh-better-sidebar"] section')]
    const order = sections.map(section => section.hasAttribute('data-detail-document') ? 'detail' : section.hasAttribute('data-plugin-versions') ? 'version-information' : 'other')
    expect(order).toContain('detail')
    expect(order).toContain('version-information')
    expect(screen.getByRole('heading', { name: 'Sidebar' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'shot' }).getAttribute('src'))
      .toBe('https://dsh.example/api/plugin-manager/detail-file?bundle=dsh-better-sidebar&document=guide/DETAIL.md&path=img/a.png')
    const failures = [['too-large', en.detailTooLarge], ['network', en.detailNetwork], ['denied', en.detailFailed], ['invalid', en.detailInvalid], ['other', en.detailFailed]] as const
    for (const [failure, text] of failures) {
      await b.setDetails({ [key]: { status: 'error', failure } })
      expect(screen.getByRole('alert').textContent).toBe(text)
    }
    await fireEvent.click(screen.getByRole('button', { name: en.retry }))
    await b.setDetails({ [key]: { status: 'loading', retrying: true } })
    expect(screen.getByRole('tab', { name: en.unifiedOverview }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('button', { name: en.retry }).getAttribute('aria-busy')).toBe('true')
    expect(b.actions.retryDetail).toHaveBeenCalledWith('dsh-better-sidebar', '0.16.0', 'en', false)
    await b.setDetails({ [key]: { status: 'ready', detail: { status: 'none' } } })
    expect(screen.queryByRole('tab', { name: en.unifiedOverview })).toBeNull()
    expect(document.querySelector('[data-detail-document]')).toBeNull()
    // A read the controller forgot, after a profile change, starts again.
    await b.setDetails({})
    expect(b.actions.loadDetail).toHaveBeenLastCalledWith('dsh-better-sidebar', '0.16.0', 'en', false)
  })

  it('renders official convention hero previews synchronously without an enlargement modal and never lifts third-party images into the hero', async () => {
    vi.stubGlobal('__DSH_OFFICIAL_PREVIEWS__', {
      '@deepseek-ai/dsh-experimental-forge-bundle': { default: true, zh: true },
    })
    try {
      const official = pkg({ name: '@deepseek-ai/dsh-experimental-forge-bundle', official: true, installed: false })
      const thirdParty = pkg({ name: 'dsh-third-party', official: false, installed: true })
      const b = renderTab({ packages: [thirdParty, official] })
      await fireEvent.click(screen.getByRole('button', { name: 'dsh-third-party' }))

      // Third-party package never gets a hero preview, even when DETAIL.md is a single relative image; it stays in Overview.
      const thirdPartyKey = bundleDetailKey('dsh-third-party', '0.16.0', 'en')
      await b.setDetails({ [thirdPartyKey]: { status: 'ready', detail: { status: 'found', origin: 'locale', path: 'DETAIL.md', markdown: '![Third party shot](preview.svg)' } } })
      const thirdDetail = document.querySelector('[data-plugin-detail="dsh-third-party"]') as HTMLElement
      expect(thirdDetail.querySelector('[data-plugin-preview]')).toBeNull()
      expect(within(thirdDetail).getByRole('tab', { name: en.unifiedOverview })).toBeTruthy()

      // Official package renders its convention hero preview synchronously on first paint before DETAIL.md loads.
      await fireEvent.click(screen.getByRole('button', { name: '@deepseek-ai/dsh-experimental-forge-bundle' }))
      const officialDetail = document.querySelector('[data-plugin-detail="@deepseek-ai/dsh-experimental-forge-bundle"]') as HTMLElement
      const stage = officialDetail.querySelector('[data-plugin-preview] > [aria-busy]') as HTMLElement
      const initialImg = within(stage).getByRole('img', { name: en.unifiedPreviewFor.replace('{name}', '@deepseek-ai/dsh-experimental-forge-bundle') })
      expect(initialImg.getAttribute('src'))
        .toBe('https://dsh.example/api/plugin-manager/detail-file?bundle=@deepseek-ai/dsh-experimental-forge-bundle&document=docs/DETAIL.md&path=preview.svg')

      // When single-image DETAIL.md arrives for an official bundle, it supplies localized alt and hides the duplicate Overview tab.
      const officialKey = bundleDetailKey('@deepseek-ai/dsh-experimental-forge-bundle', '0.16.0', 'en')
      await b.setDetails({ [officialKey]: { status: 'ready', detail: { status: 'found', origin: 'locale', path: 'docs/DETAIL.md', markdown: '![Forge preview](preview.svg)' } } })
      expect(within(officialDetail).queryByRole('tab', { name: en.unifiedOverview })).toBeNull()
      const img = within(stage).getByRole('img', { name: 'Forge preview' })
      await fireEvent.load(img)
      await fireEvent.click(stage)
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.queryByRole('dialog')).toBeNull()

      // Image failure falls back to unavailable copy in the inline stage.
      await fireEvent.error(img)
      expect(within(stage).getByRole('status', { name: en.unifiedPreviewMissing }).textContent).toBe('')
      await fireEvent.click(stage)
      expect(screen.queryByRole('dialog')).toBeNull()

      // Blank markdown keeps Overview hidden; when detailImage declines the URL, no hero preview renders.
      await b.setDetails({ [officialKey]: { status: 'ready', detail: { status: 'found', origin: 'locale', path: 'docs/DETAIL.md', markdown: '   ' } } })
      expect(within(officialDetail).queryByRole('tab', { name: en.unifiedOverview })).toBeNull()
      b.actions.detailImage.mockReturnValue(undefined)
      await b.setDetails({ [officialKey]: { status: 'ready', detail: { status: 'found', origin: 'locale', path: 'docs/DETAIL.md', markdown: '![ext](https://example.com/a.png)' } } })
      expect(officialDetail.querySelector('[data-plugin-preview]')).toBeNull()
      expect(within(officialDetail).getByRole('tab', { name: en.unifiedOverview })).toBeTruthy()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  describe('installed connector hero previews', async () => {
    it.each([
      ['@deepseek-ai/dsh-feishu', 'Feishu'],
      ['@deepseek-ai/dsh-wecom', 'WeCom'],
      ['@deepseek-ai/dsh-dingtalk', 'DingTalk'],
      ['@deepseek-ai/dsh-tencent-meeting', 'Tencent Meeting'],
      ['@deepseek-ai/dsh-notion', 'Notion'],
      ['@deepseek-ai/dsh-tencent-docs', 'Tencent Docs'],
      ['@deepseek-ai/dsh-linear', 'Linear'],
    ] as const)('shows %s above settings without reclassifying its installed identity', async (name, title) => {
      vi.stubGlobal('__DSH_OFFICIAL_PREVIEWS__', { [name]: { default: true, zh: true } })
      try {
        const icon = 'data:image/svg+xml;base64,PHN2Zy8+'
        const connector = pkg({ name, official: false, installed: true, meta: { title, icon } })
        const fixture = renderTab({ packages: [connector] })
        await fireEvent.click(screen.getByRole('button', { name: title }))
        const detail = document.querySelector(`[data-plugin-detail="${name}"]`) as HTMLElement
        const header = detail.querySelector('[data-has-preview="true"]') as HTMLElement
        expect(header).not.toBeNull()
        expect(within(header).getByRole('heading', { level: 3, name: title })).toBeTruthy()
        expect(within(header).queryByText(name)).toBeNull()
        expect(detail.querySelector('[data-plugin-source] [data-plugin-name]')?.textContent).toBe(name)
        expect(within(header).queryByText(en.statusBeta)).toBeNull()
        const stage = header.querySelector('[data-plugin-preview] > [aria-busy]') as HTMLElement
        const image = within(stage).getByRole('img', { name: en.unifiedPreviewFor.replace('{name}', title) })
        expect(image.getAttribute('src'))
          .toBe(`https://dsh.example/api/plugin-manager/detail-file?bundle=${name}&document=docs/DETAIL.md&path=preview.svg`)
        expect(stage.getAttribute('aria-busy')).toBe('true')
        expect(stage.tagName).toBe('DIV')
        const skeleton = stage.querySelector('[data-plugin-preview-skeleton]') as HTMLElement
        expect(skeleton).not.toBeNull()
        expect(skeleton.closest('[aria-hidden="true"]')).not.toBeNull()
        expect(header.querySelector('img[alt=""]')?.getAttribute('src')).toBe(icon)
        const sidebarRow = document.querySelector(`[data-mine-group] [data-plugin-package="${name}"]`) as HTMLElement
        expect(sidebarRow.closest('[data-mine-group]')?.getAttribute('data-mine-group')).toBe('installed')
        expect(sidebarRow.querySelector('img')?.getAttribute('src')).toBe(icon)
        const toggle = within(header).getByRole('switch', { name: en.enableToggle.replace('{name}', title) })
        expect(toggle.getAttribute('aria-checked')).toBe('true')
        expect(within(header).getByText(en.unifiedDisablePlugin)).toBeTruthy()
        await fireEvent.click(toggle)
        expect(fixture.actions.setEnabled).toHaveBeenCalledExactlyOnceWith(name, false)
        await fixture.set({ packages: [{ ...connector, enabled: false }] })
        expect(within(header).getByRole('switch', { name: en.enableToggle.replace('{name}', title) }).getAttribute('aria-checked')).toBe('false')
        expect(within(header).getByText(en.unifiedEnablePlugin)).toBeTruthy()
        expect(fixture.store.getSnapshot().packages[0]?.official).toBe(false)
        expect(fixture.actions.loadDetail).toHaveBeenCalledWith(name, '0.16.0', 'en', false)

        const key = bundleDetailKey(name, '0.16.0', 'en')
        await fixture.setDetails({ [key]: { status: 'loading' } })
        expect(within(detail).queryByRole('tab', { name: en.unifiedOverview })).toBeNull()
        await fixture.setDetails({ [key]: { status: 'ready', detail: {
          status: 'found', origin: 'locale', path: 'docs/DETAIL.md', markdown: `![${title} preview](preview.svg)`,
        } } })
        expect(within(detail).queryByRole('tab', { name: en.unifiedOverview })).toBeNull()
        expect(detail.querySelector('[data-detail-document]')).toBeNull()
        expect(detail.querySelectorAll('[data-plugin-preview]')).toHaveLength(1)
        expect(within(stage).getAllByRole('img', { name: `${title} preview` })).toHaveLength(1)
        await fireEvent.load(within(stage).getByRole('img', { name: `${title} preview` }))
        expect(stage.querySelector('[data-plugin-preview-skeleton]')).toBeNull()
        expect(stage.hasAttribute('disabled')).toBe(false)
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it.each([
      '# Connector guide\n\nConnect your workspace.',
      '# Connector guide\n\n![Connector preview](preview.svg)',
      '![First preview](preview.svg)\n\n![Second preview](another.svg)',
    ])('keeps connector document content in Overview: %s', async (markdown) => {
      const name = '@deepseek-ai/dsh-feishu'
      vi.stubGlobal('__DSH_OFFICIAL_PREVIEWS__', { [name]: { default: true } })
      try {
        const fixture = renderTab({ packages: [pkg({ name, official: false, installed: true })] })
        await fireEvent.click(screen.getByRole('button', { name }))
        const key = bundleDetailKey(name, '0.16.0', 'en')
        await fixture.setDetails({ [key]: { status: 'ready', detail: { status: 'found', origin: 'locale', path: 'docs/DETAIL.md', markdown } } })
        const detail = document.querySelector(`[data-plugin-detail="${name}"]`) as HTMLElement
        expect(detail.querySelector('[data-plugin-preview]')).not.toBeNull()
        await fireEvent.click(within(detail).getByRole('tab', { name: en.unifiedOverview }))
        expect(within(detail).getByRole('tab', { name: en.unifiedOverview }).getAttribute('aria-selected')).toBe('true')
        expect(detail.querySelector('[data-detail-document]')).not.toBeNull()
        if (markdown.startsWith('#')) expect(within(detail).getByRole('heading', { name: 'Connector guide' })).toBeTruthy()
        else expect(within(detail).getByRole('img', { name: 'Second preview' })).toBeTruthy()
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it.each(['missing artwork', 'unresolved hero URL'] as const)('keeps an image-only connector document in Overview with %s', async (missing) => {
      const name = '@deepseek-ai/dsh-feishu'
      vi.stubGlobal('__DSH_OFFICIAL_PREVIEWS__', missing === 'missing artwork' ? {} : { [name]: { default: true } })
      try {
        const fixture = renderTab({ packages: [pkg({ name, official: false, installed: true })] })
        if (missing === 'unresolved hero URL') {
          fixture.actions.detailImage.mockImplementation((bundle, document, destination) => document === 'docs/DETAIL.md'
            ? undefined
            : `https://dsh.example/api/plugin-manager/detail-file?bundle=${bundle}&document=${document}&path=${destination}`)
        }
        await fireEvent.click(screen.getByRole('button', { name }))
        const key = bundleDetailKey(name, '0.16.0', 'en')
        await fixture.setDetails({ [key]: { status: 'ready', detail: {
          status: 'found', origin: 'locale', path: 'guide/DETAIL.md', markdown: '![Connector document preview](preview.svg)',
        } } })
        const detail = document.querySelector(`[data-plugin-detail="${name}"]`) as HTMLElement
        expect(detail.querySelector('[data-plugin-preview]')).toBeNull()
        await fireEvent.click(within(detail).getByRole('tab', { name: en.unifiedOverview }))
        expect(within(detail).getByRole('img', { name: 'Connector document preview' }).getAttribute('src'))
          .toBe(`https://dsh.example/api/plugin-manager/detail-file?bundle=${name}&document=guide/DETAIL.md&path=preview.svg`)
      } finally {
        vi.unstubAllGlobals()
      }
    })
  })

  describe('hero preview loading', async () => {
    const name = '@deepseek-ai/dsh-experimental-forge-bundle'
    const key = bundleDetailKey(name, '0.16.0', 'en')
    const openPreview = async () => {
      vi.stubGlobal('__DSH_OFFICIAL_PREVIEWS__', { [name]: { default: true, zh: true } })
      const fixture = renderTab({ packages: [pkg({ name, official: true, installed: false })] })
      await fireEvent.click(screen.getByRole('button', { name }))
      return fixture
    }
    const stage = () => document.querySelector('[data-plugin-preview] > [aria-busy]') as HTMLElement
    const image = () => within(stage()).getByRole('img')
    const skeleton = () => stage().querySelector('[data-plugin-preview-skeleton]')

    it('keeps the pending preview decorative and non-interactive without hiding the package detail', async () => {
      try {
        const fixture = await openPreview()
        const pendingStage = stage()
        const pendingImage = image()
        expect(skeleton()?.tagName).toBe('SPAN')
        expect(skeleton()?.closest('[aria-hidden="true"]')).not.toBeNull()
        expect(pendingStage.getAttribute('data-preview-loading')).toBe('true')
        expect(pendingStage.getAttribute('aria-busy')).toBe('true')
        expect(pendingStage.tagName).toBe('DIV')
        expect(pendingImage.getAttribute('src')).toContain('path=preview.svg')
        expect(screen.getByRole('heading', { name })).toBeTruthy()
        expect(screen.getByRole('tabpanel')).toBeTruthy()
        expect(document.querySelector(`[data-plugin-detail="${name}"]`)?.hasAttribute('hidden')).toBe(false)
        expect(fixture.actions.loadDetail).toHaveBeenCalledWith(name, '0.16.0', 'en', false)
        await fireEvent.click(pendingStage)
        expect(screen.queryByRole('dialog')).toBeNull()

        await fireEvent.load(pendingImage)
        expect(stage()).toBe(pendingStage)
        expect(skeleton()).toBeNull()
        expect(stage().getAttribute('data-preview-loading')).not.toBe('true')
        expect(stage().getAttribute('aria-busy')).not.toBe('true')
        expect(stage().hasAttribute('disabled')).toBe(false)
        await fireEvent.click(stage())
        expect(screen.queryByRole('dialog')).toBeNull()
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it.each(['load', 'error'] as const)('resets preview loading on source changes and ignores the old image late %s event', async (lateEvent) => {
      try {
        const fixture = await openPreview()
        const firstImage = image()
        await fireEvent.load(firstImage)
        expect(skeleton()).toBeNull()
        fixture.actions.detailImage.mockReturnValue('/second-preview.svg')
        await fixture.setDetails({ [key]: { status: 'ready', detail: { status: 'found', origin: 'locale', path: 'docs/DETAIL.md', markdown: '![Second preview](preview.svg)' } } })
        const secondImage = image()
        expect(secondImage.getAttribute('src')).toBe('/second-preview.svg')
        expect(stage().getAttribute('data-preview-loading')).toBe('true')
        expect(stage().tagName).toBe('DIV')
        expect(skeleton()).not.toBeNull()
        fireEvent[lateEvent](firstImage)
        expect(image()).toBe(secondImage)
        expect(skeleton()).not.toBeNull()
        await fireEvent.error(secondImage)
        expect(skeleton()).toBeNull()
        expect(stage().getAttribute('aria-busy')).not.toBe('true')
        expect(stage().hasAttribute('disabled')).toBe(false)
        expect(within(stage()).getByRole('status', { name: en.unifiedPreviewMissing }).textContent).toBe('')
        await fireEvent.click(stage())
        expect(screen.queryByRole('dialog')).toBeNull()

        fixture.actions.detailImage.mockReturnValue('/third-preview.svg')
        await fixture.setDetails({ [key]: { status: 'ready', detail: { status: 'found', origin: 'locale', path: 'docs/DETAIL.md', markdown: '![Third preview](preview.svg)' } } })
        const thirdImage = image()
        expect(thirdImage.getAttribute('src')).toBe('/third-preview.svg')
        expect(skeleton()).not.toBeNull()
        fireEvent[lateEvent](secondImage)
        expect(image()).toBe(thirdImage)
        expect(skeleton()).not.toBeNull()
        await fireEvent.load(thirdImage)
        expect(skeleton()).toBeNull()
        expect(stage().hasAttribute('disabled')).toBe(false)
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it.each([22, 0])('settles complete cached preview images synchronously with naturalWidth=%s', async (naturalWidth) => {
      try {
        vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
        vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(naturalWidth)
        await openPreview()
        expect(skeleton()).toBeNull()
        expect(stage().getAttribute('data-preview-loading')).not.toBe('true')
        expect(stage().getAttribute('aria-busy')).not.toBe('true')
        expect(stage().hasAttribute('disabled')).toBe(false)
        if (naturalWidth > 0) {
          expect(image()).toBeTruthy()
          await fireEvent.click(stage())
          expect(screen.queryByRole('dialog')).toBeNull()
        } else {
          expect(within(stage()).queryByRole('img')).toBeNull()
          expect(within(stage()).getByRole('status', { name: en.unifiedPreviewMissing }).textContent).toBe('')
        }
      } finally {
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
      }
    })
  })

  it('renders loading and empty states when BundleDetailSection is mounted directly', async () => {
    const load = vi.fn()
    const retry = vi.fn()
    const image = vi.fn(() => undefined)
    const key = bundleDetailKey('dsh-direct', '1.0.0', 'en')
    const { rerender, container } = render(
      h(BundleDetailSection, { name: "dsh-direct", version: "1.0.0", fromNpm: false, language: "en", details: {}, t: translate(en), load: load, retry: retry, image: image }),
    )
    expect(screen.getByRole('status', { name: en.detailLoading })).toBeTruthy()
    await rerender(
      h(BundleDetailSection, { name: "dsh-direct", version: "1.0.0", fromNpm: false, language: "en", details: { [key]: { status: 'ready', detail: { status: 'none' } } }, t: translate(en), load: load, retry: retry, image: image }),
    )
    expect(container.querySelector('[data-detail-document]')).toBeNull()
  })

  it('says where a bundle comes from: the spec that installs it, or built in, with its version', async () => {
    const b = renderTab({ packages: [
      pkg({ source: 'github:someone/dsh-better-sidebar' }),
      { name: 'dsh-official', installed: false, official: true, availability: 'installation', optional: true, removable: false, enabled: false, rows: [] },
      { name: 'dsh-shadowed', installed: true, official: false, availability: 'profile', optional: false, removable: false, enabled: true, rows: [] },
      { name: 'dsh-missing', installed: false, official: false, availability: 'missing', optional: false, removable: true, enabled: true, error: { code: 'unknown-plugin' }, rows: [] },
    ] })
    const facts = (): string[] => [...document.querySelectorAll('[data-plugin-source] dt, [data-plugin-source] dd')].map(node => node.textContent)
    await act(() => { b.navigation.actions.setView({ kind: 'package', name: 'dsh-better-sidebar' }) })
    expect(within(document.querySelector('[data-plugin-versions]') as HTMLElement).getByRole('heading').textContent).toBe(en.versionsTitle)
    expect(facts()).toEqual([en.sourceVersion, '0.16.0', en.sourceSpec, 'github:someone/dsh-better-sidebar', en.sourcePackageName, 'dsh-better-sidebar'])
    expect(document.querySelector('[data-plugin-name]')?.closest('[data-plugin-source]')).not.toBeNull()
    expect(document.querySelector('[data-plugin-detail] [class*="hero"] [data-plugin-name]')).toBeNull()
    await act(() => { b.navigation.actions.setView({ kind: 'package', name: 'dsh-official' }) })
    expect(facts()).toEqual([en.sourceSpec, en.sourceBuiltIn, en.sourcePackageName, 'dsh-official'])
    // A profile dependency the installation also supplies loads the installation's copy.
    await act(() => { b.navigation.actions.setView({ kind: 'package', name: 'dsh-shadowed' }) })
    expect(facts()).toEqual([en.sourceSpec, en.sourceBuiltIn, en.sourcePackageName, 'dsh-shadowed'])
    await act(() => { b.navigation.actions.setView({ kind: 'package', name: 'dsh-missing' }) })
    expect(facts()).toEqual([en.sourceSpec, en.sourceNotInstalled, en.sourcePackageName, 'dsh-missing'])
    // A bundle whose files are not installed is read from the npm file CDNs.
    expect(b.actions.loadDetail).toHaveBeenLastCalledWith('dsh-missing', undefined, 'en', true)
  })

  it.each([en, zh])('keeps the package identity in source information for an installation-provided bundle', async (dictionary) => {
    const name = '@acme/long-package-name-for-the-reader-bundle'
    const b = renderTab({ packages: [pkg({
      name, installed: false, availability: 'installation', optional: true, removable: false,
      meta: { title: { en: 'Reader', zh: '朗读' } },
    })] })
    await b.setLanguage(dictionary)
    await act(() => { b.navigation.actions.setView({ kind: 'package', name }) })
    const source = document.querySelector('[data-plugin-source]') as HTMLElement
    expect(within(source).getByText(dictionary.sourcePackageName)).toBeTruthy()
    expect(within(source).getByText(name)).toBeTruthy()
    expect([...source.querySelectorAll('dt, dd')].map(node => node.textContent)).toEqual([
      dictionary.sourceVersion, '0.16.0', dictionary.sourceSpec, dictionary.sourceBuiltIn, dictionary.sourcePackageName, name,
    ])
    expect(document.querySelector('[data-plugin-detail] [class*="hero"] [data-plugin-name]')).toBeNull()
  })

  it('preserves the requested bundle through StrictMode effect replay and page remounts', async () => {
    const b = renderTab({ packages: [pkg()] })
    b.unmount()
    await act(() => { b.navigation.actions.setView({ kind: 'package', name: 'dsh-better-sidebar' }) })
    const view = render(h(Fragment, null, [h(PluginManagerPage, { ...b.props })]))
    expect(document.querySelector('[data-plugin-detail="dsh-better-sidebar"]')).not.toBeNull()
    view.unmount()
    render(h(PluginManagerPage, { ...b.props }))
    expect(document.querySelector('[data-plugin-detail="dsh-better-sidebar"]')).not.toBeNull()
  })

  it('asks the store once mounted and renders the loading, unavailable, error, and empty states', async () => {
    const { actions, set, navigation } = renderTab({ status: 'loading' })
    expect(actions.ensure).toHaveBeenCalledTimes(1)
    const loading = screen.getByRole('status', { name: en.loading })
    expect(screen.getByRole('navigation').contains(loading)).toBe(true)
    expect(document.querySelector('[data-plugin-loading]')).toBeNull()
    expect(screen.getByRole('heading', { name: en.mineSelectTitle })).toBeTruthy()
    expect(screen.getByText(en.mineSelectHint)).toBeTruthy()
    expect(loading.querySelector('button, input, [data-state="ongoing"]')).toBeNull()
    expect(document.querySelector('[data-plugin-panel]')?.getAttribute('aria-busy')).toBe('true')
    expect(screen.getByRole('button', { name: en.addPlugin })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: en.chooseAddMethod })).toHaveProperty('disabled', true)
    await act(() => { navigation.actions.setView({ kind: 'package', name: 'dsh-pending' }) })
    await set({ status: 'idle' })
    expect(document.querySelector('[data-plugin-loading]')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
    await act(() => { navigation.actions.setView({ kind: 'list' }) })
    await set({ status: 'unavailable' })
    expect(screen.queryByRole('status', { name: en.loading })).toBeNull()
    expect(screen.getByRole('status').querySelector('[data-state="idle"]')).not.toBeNull()
    await set({ status: 'error' })
    expect(screen.getByRole('alert').textContent).toBe(en.error)
    await fireEvent.click(screen.getByRole('button', { name: en.retry }))
    expect(actions.refresh).toHaveBeenCalledTimes(1)
    await fireEvent.click(screen.getByRole('button', { name: en.refresh }))
    expect(actions.refresh).toHaveBeenCalledTimes(2)
    await set({ status: 'ready' })
    expect(screen.getByText(en.empty)).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: en.addPlugin }))
    expect(actions.openInstall).toHaveBeenCalledTimes(1)
  })

  describe('default workspace landing during inventory loading', async () => {
    it.each(['idle', 'loading'] as const)('shows the welcome artwork for unselected %s list and empty views', async (status) => {
      const fixture = renderTab({ status })
      const welcome = () => {
        expect(document.querySelector('[data-plugin-loading]')).toBeNull()
        const heading = screen.getByRole('heading', { name: en.mineSelectTitle })
        expect(screen.getByText(en.mineSelectHint)).toBeTruthy()
        const artwork = document.querySelector('[data-plugin-empty-artwork]')
        expect(artwork).not.toBeNull()
        expect(artwork?.getAttribute('aria-hidden')).toBe('true')
        expect(artwork?.closest('[data-empty="true"]')?.contains(heading)).toBe(true)
        const announcements = screen.queryAllByRole('status', { name: en.loading })
        expect(announcements).toHaveLength(status === 'loading' ? 1 : 0)
        if (status === 'loading') expect(screen.getByRole('navigation').contains(announcements[0] ?? null)).toBe(true)
      }
      welcome()
      await act(() => { fixture.navigation.actions.setView({ kind: 'empty' }) })
      welcome()
      await act(() => { fixture.navigation.actions.setView({ kind: 'list' }) })
      welcome()
    })

    it.each([
      { kind: 'package', name: 'dsh-better-sidebar' },
      { kind: 'item', id: 'subagent' },
      { kind: 'row', name: 'dsh-better-sidebar', rowId: 'sidebar' },
      { kind: 'section', sectionId: 'settings', entryId: 'settings-entry' },
    ] as const)('keeps the detail skeleton only for an explicit loading $kind target', async (target) => {
      const fixture = renderTab({ status: 'loading' })
      expect(document.querySelector('[data-plugin-loading]')).toBeNull()
      await act(() => { fixture.navigation.actions.setView(target) })
      const detailSkeleton = document.querySelector('[data-plugin-loading]')
      expect(detailSkeleton).not.toBeNull()
      expect(screen.getByRole('status', { name: en.loading })).toBe(detailSkeleton)
      expect(screen.queryByRole('heading', { name: en.mineSelectTitle })).toBeNull()
      await act(() => { fixture.navigation.actions.setView({ kind: 'list' }) })
      expect(document.querySelector('[data-plugin-loading]')).toBeNull()
      expect(screen.getByRole('heading', { name: en.mineSelectTitle })).toBeTruthy()
      expect(screen.getByRole('navigation').contains(screen.getByRole('status', { name: en.loading }))).toBe(true)
    })

    it('preserves an explicitly selected loading package when inventory becomes ready', async () => {
      const fixture = renderTab({ status: 'loading' })
      await act(() => { fixture.navigation.actions.setView({ kind: 'package', name: 'dsh-better-sidebar' }) })
      expect(document.querySelector('[data-plugin-loading]')).not.toBeNull()
      await fixture.set({ status: 'ready', packages: [pkg()] })
      expect(document.querySelector('[data-plugin-loading]')).toBeNull()
      expect(document.querySelector('[data-plugin-detail="dsh-better-sidebar"]')).not.toBeNull()
      expect(screen.getByRole('button', { name: 'dsh-better-sidebar' }).getAttribute('aria-current')).toBe('page')
    })

    it('keeps the compact default loading view on the list and preserves unavailable copy', async () => {
      const fixture = renderTab({ status: 'loading' })
      await fixture.setMineCompact(true)
      expect(screen.getByRole('navigation')).toBeTruthy()
      expect(screen.queryByRole('heading', { name: en.mineSelectTitle })).toBeNull()
      expect(document.querySelector('[data-plugin-empty-artwork]')).not.toBeNull()
      expect(document.querySelector('[data-plugin-loading]')).toBeNull()
      expect(screen.getByRole('navigation').contains(screen.getByRole('status', { name: en.loading }))).toBe(true)
      await fixture.setMineCompact(false)
      await fixture.set({ status: 'unavailable' })
      expect(screen.getByRole('status').textContent).toContain(en.unavailable)
      expect(screen.queryByRole('status', { name: en.loading })).toBeNull()
      expect(screen.queryByRole('heading', { name: en.mineSelectTitle })).toBeNull()
      expect(document.querySelector('[data-plugin-loading]')).toBeNull()
    })
  })

  it('shows skeletons only while loading and keeps ready cards during refresh and switching', async () => {
    const { actions, set } = renderTab({ status: 'idle' })
    expect(screen.queryByRole('status', { name: en.loading })).toBeNull()
    await set({ status: 'loading' })
    expect(screen.getByRole('status', { name: en.loading })).toBeTruthy()
    await set({ status: 'ready', packages: [pkg()] })
    expect(screen.queryByRole('status', { name: en.loading })).toBeNull()
    expect(document.querySelector('[data-plugin-panel]')?.getAttribute('aria-busy')).toBe('false')
    await fireEvent.click(screen.getByRole('button', { name: en.refresh }))
    expect(actions.refresh).toHaveBeenCalledTimes(1)
    await set({ busy: ['dsh-better-sidebar'] })
    expect(screen.queryByRole('status', { name: en.loading })).toBeNull()
    expect(screen.getByRole('button', { name: 'dsh-better-sidebar' })).toBeTruthy()
    expect(within(screen.getByRole('navigation', { name: en.mineNavigation })).queryByRole('switch')).toBeNull()
  })

  it('shows refresh progress on the disabled button while preserving cards, then restores it without a toast', async () => {
    const { actions, set } = renderTab({ packages: [pkg()] })
    const refresh = screen.getByRole('button', { name: en.refresh })
    const card = screen.getByRole('button', { name: 'dsh-better-sidebar' })
    expect(refresh).toHaveProperty('disabled', false)
    expect(refresh.getAttribute('title')).toBeNull()
    await fireEvent.click(refresh)
    expect(actions.refresh).toHaveBeenCalledOnce()
    await set({ refreshStatus: 'refreshing' })
    expect(refresh).toHaveProperty('disabled', true)
    expect(refresh.getAttribute('aria-busy')).toBe('true')
    expect(refresh.querySelector('[data-state="ongoing"]')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'dsh-better-sidebar' })).toBe(card)
    expect(screen.queryByRole('status', { name: en.loading })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    await fireEvent.click(refresh)
    expect(actions.refresh).toHaveBeenCalledOnce()
    await set({ refreshStatus: 'idle' })
    expect(refresh).toHaveProperty('disabled', false)
    expect(refresh.getAttribute('aria-busy')).toBe('false')
    expect(refresh.querySelector('[data-state="ongoing"]')).toBeNull()
    expect(screen.getByRole('button', { name: 'dsh-better-sidebar' })).toBe(card)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(actions.dismissNotice).not.toHaveBeenCalled()
  })

  it.each(['list', 'detail'] as const)('keeps cached %s content with one localized refresh toast and no inline retry', async (view) => {
    const { set, setLanguage } = renderTab({ packages: [pkg()] })
    if (view === 'detail') await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
    const content = document.querySelector(view === 'detail' ? '[data-plugin-detail]' : '[data-plugin-package]')
    for (const dict of [en, zh]) {
      await setLanguage(dict)
      await set({ status: 'ready', refreshStatus: 'idle', notice: { kind: 'refresh-failed', seq: 1 } })
      expect(screen.getAllByRole('alert')).toHaveLength(1)
      const toast = screen.getByRole('alert')
      expect(toast.textContent).toBe(dict.refreshError)
      expect(toast.parentElement).toBe(document.body)
      expect(document.querySelector('[data-plugin-panel]')?.contains(toast)).toBe(false)
      expect(screen.queryByRole('button', { name: dict.retry })).toBeNull()
      expect(content?.isConnected).toBe(true)
      await set({ refreshStatus: 'refreshing', notice: null })
      expect(screen.queryByRole('alert')).toBeNull()
      expect(content?.isConnected).toBe(true)
      await set({ refreshStatus: 'idle' })
      expect(screen.queryByRole('alert')).toBeNull()
    }
  })

  it.each(['list', 'configuration detail'] as const)('reports an uncached refresh failure by toast and keeps the list retry in %s', async (view) => {
    const { actions, set, setLanguage } = renderTab(
      { status: 'error' },
      { items: [{ id: 'bash', label: 'Shell' }] },
    )
    if (view === 'configuration detail') await fireEvent.click(screen.getByRole('button', { name: 'Shell' }))
    for (const dict of [en, zh]) {
      await setLanguage(dict)
      await set({ status: 'error', refreshStatus: 'idle', notice: { kind: 'refresh-failed', seq: 1 } })
      expect(screen.getByText(dict.refreshError).closest('[role="alert"]')?.parentElement).toBe(document.body)
      await set({ notice: null })
      const alert = screen.getByRole('alert')
      expect(alert.textContent).toBe(dict.error)
      const list = document.querySelector('[data-plugin-scroll-list]')!
      expect(list.lastElementChild?.contains(alert)).toBe(true)
      const retry = screen.getByRole('button', { name: dict.retry })
      await fireEvent.click(retry)
      await set({ refreshStatus: 'retrying' })
      expect(screen.getByRole('alert')).toBe(alert)
      expect(screen.getByRole('button', { name: dict.retry })).toBe(retry)
      expect(retry.getAttribute('aria-busy')).toBe('true')
      expect(retry.querySelector('[data-state="ongoing"]')).not.toBeNull()
      expect(retry).toHaveProperty('disabled', true)
      await fireEvent.click(retry)
      await set({ refreshStatus: 'idle' })
      expect(retry).toHaveProperty('disabled', false)
      expect(retry.querySelector('[data-state="ongoing"]')).toBeNull()
    }
    expect(actions.refresh).toHaveBeenCalledTimes(2)
  })

  it.each(['before', 'after'] as const)('keeps the refresh toast when navigation leaves %s the failure arrives', async (navigation) => {
    vi.useFakeTimers()
    try {
      const { actions, set, hidePage } = renderTab({ packages: [pkg()] })
      await set({ refreshStatus: 'refreshing' })
      if (navigation === 'before') await hidePage()
      await set({ refreshStatus: 'idle', notice: { kind: 'refresh-failed', seq: 1 } })
      const toast = screen.getByRole('alert')
      expect(toast.textContent).toBe(en.refreshError)
      if (navigation === 'after') await hidePage()
      expect(document.querySelector('[data-plugin-panel]')).toBeNull()
      expect(screen.getByRole('alert')).toBe(toast)
      expect(toast.style.getPropertyValue('--dsh-toast-hold')).toBe('3000ms')
      await act(() => { vi.advanceTimersByTime(3_999) })
      expect(actions.dismissNotice).not.toHaveBeenCalled()
      await act(() => { vi.advanceTimersByTime(1) })
      expect(actions.dismissNotice).toHaveBeenCalledOnce()
      await set({ notice: null })
      expect(screen.queryByRole('alert')).toBeNull()
    } finally {
      cleanup()
      vi.useRealTimers()
    }
  })

  it('gives a repeated refresh failure its own toast lifetime without extending it for locale changes', async () => {
    vi.useFakeTimers()
    try {
      const { actions, set, setLanguage } = renderTab({ notice: { kind: 'refresh-failed', seq: 1 } })
      await act(() => { vi.advanceTimersByTime(2_000) })
      await set({ notice: { kind: 'refresh-failed', seq: 2 } })
      await act(() => { vi.advanceTimersByTime(2_000) })
      expect(actions.dismissNotice).not.toHaveBeenCalled()
      await setLanguage(zh)
      expect(screen.getByRole('alert').textContent).toBe(zh.refreshError)
      await act(() => { vi.advanceTimersByTime(2_000) })
      expect(actions.dismissNotice).toHaveBeenCalledOnce()
    } finally {
      cleanup()
      vi.useRealTimers()
    }
  })

  it('keeps the read failure and its retry visible while a detail page is open', async () => {
    const { actions, set } = renderTab({ packages: [pkg()] })
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
    expect(screen.queryByRole('alert')).toBeNull()
    await set({ status: 'error' })
    expect(screen.getByRole('alert').textContent).toBe(en.error)
    await fireEvent.click(screen.getByRole('button', { name: en.retry }))
    expect(actions.refresh).toHaveBeenCalledTimes(1)
    // The detail keeps showing the kept data behind the alert.
    expect(document.querySelector('[data-plugin-detail]')).not.toBeNull()
  })

  it('lists installed and official bundles in sidebar groups, dims disabled entries, and shows detail states', async () => {
    const { actions } = renderTab({
      packages: [
        pkg({ meta: { description: { en: 'A sidebar.' } } }),
        pkg({ name: 'dsh-broken', enabled: false, error: { code: 'not-bundle' } }),
        pkg({ name: '@deepseek-ai/dsh-web-app', installed: false, removable: false }),
        pkg({ name: 'dsh-protected', readOnlyReason: 'management-required' }),
        pkg({ name: '@acme/dsh-tool', enabled: false }),
        // Selected by the profile but not a bundle: its layer is skipped, so it reads as not running.
        pkg({ name: 'dsh-selected', installed: false, error: { code: 'not-bundle' } }),
        pkg({ name: '@deepseek-ai/dsh-experimental-voice-input-bundle', installed: false, optional: true, removable: false, enabled: false }),
      ],
      busy: ['dsh-protected'],
    })
    const installedGroup = document.querySelector('[data-mine-group="installed"]') as HTMLElement
    const experimentalGroup = document.querySelector('[data-mine-group="experimental"]') as HTMLElement
    const installedRows = [...installedGroup.querySelectorAll('[data-plugin-package]')]
    const experimentalRows = [...experimentalGroup.querySelectorAll('[data-plugin-package]')]
    expect(installedRows.map(row => row.getAttribute('data-plugin-package'))).toEqual([
      'dsh-better-sidebar', 'dsh-broken', 'dsh-protected', '@acme/dsh-tool', 'dsh-selected',
    ])
    expect(installedRows.map(row => row.getAttribute('data-enabled'))).toEqual(['true', 'false', 'true', 'false', 'true'])
    expect(experimentalRows.map(row => row.getAttribute('data-plugin-package'))).toEqual([
      '@deepseek-ai/dsh-experimental-voice-input-bundle',
    ])
    expect(experimentalRows.map(row => row.getAttribute('data-enabled'))).toEqual(['false'])
    expect(within(installedGroup).getByRole('heading', { name: en.bundlesTitle })).toBeTruthy()
    expect(within(experimentalGroup).getByRole('heading', { name: en.extensionsTitle })).toBeTruthy()
    expect(document.querySelector('[data-plugin-count]')).toBeNull()

    expect(document.querySelector('[data-plugin-detail]')).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
    const detail = (): HTMLElement => document.querySelector('[data-plugin-detail]') as HTMLElement
    expect(detail().getAttribute('data-plugin-detail')).toBe('dsh-better-sidebar')
    expect(within(detail()).getByText('A sidebar.')).toBeTruthy()
    await fireEvent.click(within(detail()).getByRole('switch', { name: en.enableToggle.replace('{name}', 'dsh-better-sidebar') }))
    expect(actions.setEnabled).toHaveBeenCalledWith('dsh-better-sidebar', false)

    // Sidebar rows only navigate; enablement remains in the selected detail.
    const acmeRow = document.querySelector('[data-plugin-package="@acme/dsh-tool"]') as HTMLElement
    expect(within(acmeRow).queryByRole('switch')).toBeNull()

    // Select broken, protected, selected, and experimental entries to inspect detail states.
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-broken' }))
    expect(within(detail()).getByText(en.statusProblem)).toBeTruthy()
    expect(within(detail()).queryByRole('switch', { name: en.enableToggle.replace('{name}', 'dsh-broken') })).toBeNull()

    await fireEvent.click(screen.getByRole('button', { name: 'dsh-protected' }))
    const locked = within(detail()).getByRole('switch', { name: en.enableToggle.replace('{name}', 'dsh-protected') })
    expect(locked).toHaveProperty('disabled', true)
    expect(locked.getAttribute('title')).toBe(en.reasonManagementRequired)

    await fireEvent.click(screen.getByRole('button', { name: 'dsh-selected' }))
    expect(within(detail()).getByText(en.statusNotRunning)).toBeTruthy()

    await fireEvent.click(screen.getByRole('button', { name: '@deepseek-ai/dsh-experimental-voice-input-bundle' }))
    expect(within(detail()).getByText(en.statusBeta)).toBeTruthy()
  })

  it('omits hidden bundles while retaining other optional and third-party bundles', async () => {
    renderTab({
      packages: [
        ...[
          '@deepseek-ai/dsh-base',
          '@deepseek-ai/dsh-web-app',
          '@deepseek-ai/dsh-desktop-host',
          '@deepseek-ai/dsh-headless',
          '@deepseek-ai/dsh-sdk-app',
          '@deepseek-ai/dsh-sdk-preset',
          '@deepseek-ai/dsh-acp-app',
          '@deepseek-ai/dsh-sdk-minimal',
          '@deepseek-ai/dsh-experimental-tool-worktree',
        ].map(name => pkg({ name })),
        pkg({ name: '@acme/dsh-base', readOnlyReason: 'management-required' }),
        pkg({ name: 'dsh-better-sidebar' }),
        pkg({ name: '@deepseek-ai/dsh-experimental-voice-input-bundle', installed: false, optional: true, removable: false }),
      ],
    })
    expect([...document.querySelectorAll('[data-mine-group] [data-plugin-package]')].map(card => card.getAttribute('data-plugin-package'))).toEqual([
      '@acme/dsh-base', 'dsh-better-sidebar', '@deepseek-ai/dsh-experimental-voice-input-bundle',
    ])
    expect(document.querySelector('[data-plugin-count]')).toBeNull()
  })

  it.each([false, true])('lists enabled Office preview and opens its details only in Desktop (desktop=%s)', async (desktop) => {
    if (desktop) {
      vi.stubGlobal('dshDesktop', {})
      onTestFinished(() => { vi.unstubAllGlobals() })
    }
    const name = '@deepseek-ai/dsh-office-frame-forwarding-bundle'
    const b = renderTab({ packages: [
      pkg({ name, optional: true, enabled: true }),
      pkg({ name: '@deepseek-ai/dsh-timeline', optional: true, enabled: false }),
    ] })
    const card = `[data-plugin-package="${name}"]`
    expect(document.querySelector(card) !== null).toBe(desktop)
    await fireEvent.click(screen.getByRole('button', { name: en.mineExpandMore.replace('{count}', '1') }))
    expect(document.querySelector(card) !== null).toBe(desktop)
    await act(() => { b.navigation.actions.setView({ kind: 'package', name }) })
    expect(document.querySelector(`[data-plugin-detail="${name}"]`) !== null).toBe(desktop)
  })

  it.each([false, true])('offers persistent terminals after Timeline with enabled=%s', async (enabled) => {
    const name = '@deepseek-ai/dsh-experimental-terminal-bundle'
    const b = renderTab({ packages: [
      pkg({ name, optional: true, installed: false, removable: false, enabled, rows: [row()] }),
      pkg({ name: '@deepseek-ai/dsh-timeline', optional: true, installed: false, removable: false, enabled: false }),
      pkg({ name: '@deepseek-ai/dsh-experimental-voice-input-bundle', official: true }),
    ] })
    const experimental = document.querySelector('[data-mine-group="experimental"]') as HTMLElement
    expect(experimental.querySelectorAll(`[data-plugin-package="${name}"]`).length > 0).toBe(enabled)
    await fireEvent.click(within(experimental).getByRole('button', { name: en.mineExpandMore.replace('{count}', enabled ? '1' : '2') }))
    expect(Array.from(experimental.querySelectorAll('[data-plugin-package]'), card => card.getAttribute('data-plugin-package'))).toEqual([
      '@deepseek-ai/dsh-experimental-voice-input-bundle', '@deepseek-ai/dsh-timeline', name,
    ])
    const card = experimental.querySelector(`[data-plugin-package="${name}"]`) as HTMLElement
    expect(within(card).queryByRole('switch')).toBeNull()
    await fireEvent.click(within(card).getByRole('button', { name }))
    const detail = document.querySelector(`[data-plugin-detail="${name}"]`) as HTMLElement
    expect(within(detail).getByText(en.statusBeta)).toBeTruthy()
    await fireEvent.click(within(detail).getByRole('switch', { name: en.enableToggle.replace('{name}', name) }))
    expect(b.actions.setEnabled).toHaveBeenCalledExactlyOnceWith(name, !enabled)
    await act(() => { b.navigation.actions.setView({ kind: 'package', name }) })
    expect(document.querySelector(`[data-plugin-detail="${name}"]`)).not.toBeNull()
    await act(() => { b.navigation.actions.setView({ kind: 'row', name, rowId: 'sidebar' }) })
    expect(document.querySelector('[data-plugin-row-detail]')).not.toBeNull()
    expect(b.actions.setRowEnabled).not.toHaveBeenCalled()
    expect(b.actions.uninstall).not.toHaveBeenCalled()
  })

  it('keeps a shipped bundle out of both collapsed and expanded lists until one of its declared rows runs', async () => {
    const hidden = '@deepseek-ai/dsh-experimental-liveshare'
    const shown = '@deepseek-ai/dsh-experimental-voice-input-bundle'
    const offer = (rows: readonly PackageRow[]): PackageView => pkg({
      name: hidden, official: true, installed: false, optional: true, removable: false, enabled: false, listedByDefault: false, rows,
    })
    const other = pkg({ name: shown, installed: false, optional: true, removable: false, enabled: false })
    const b = renderTab({ packages: [offer([]), other] })
    // The default installation carries the package but composes none of its rows.
    expect(document.querySelector(`[data-plugin-package="${hidden}"]`)).toBeNull()

    // A row inserted through cordis.patch.yml runs while the profile selects no such bundle: the entry
    // is listed as experimental exactly like a bundle the profile selected.
    await b.set({
      packages: [
        offer([row({ rowId: 'liveshare-viewer-declarations', moduleName: `${hidden}/viewer-declarations` })]),
        other,
      ],
    })
    const experimental = document.querySelector('[data-mine-group="experimental"]') as HTMLElement
    expect([...experimental.querySelectorAll('[data-plugin-package]')].map(card => card.getAttribute('data-plugin-package')))
      .toEqual([shown, hidden])

    // Disabling that row takes the entry away again, as removing it would.
    await b.set({
      packages: [
        offer([row({
          rowId: 'liveshare-viewer-declarations', moduleName: `${hidden}/viewer-declarations`,
          enabled: false, phase: null,
        })]),
        other,
      ],
    })
    expect(document.querySelector(`[data-plugin-package="${hidden}"]`)).toBeNull()
  })

  it('does not open a default-hidden bundle by id while its card is hidden', async () => {
    const hidden = '@deepseek-ai/dsh-experimental-liveshare'
    const b = renderTab({
      packages: [pkg({
        name: hidden, official: true, installed: false, optional: true, removable: false, enabled: false,
        listedByDefault: false,
      })],
    })
    expect(document.querySelector(`[data-plugin-package="${hidden}"]`)).toBeNull()
    await act(() => { b.navigation.actions.setView({ kind: 'package', name: hidden }) })
    expect(document.querySelector(`[data-plugin-detail="${hidden}"]`)).toBeNull()
  })

  it.each([false, true])('shows an empty list for hidden bundles with errors and installed=%s', async (installed) => {
    renderTab({
      packages: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-experimental-tool-worktree'].map(name => pkg({
        name, installed, error: { code: 'operation-error', diagnostic: 'Unreadable bundle' },
      })),
    })
    expect(screen.getByText(en.empty)).toBeTruthy()
    expect(document.querySelectorAll('[data-plugin-package]')).toHaveLength(0)
    expect(document.querySelectorAll('[data-plugin-count]')).toHaveLength(0)
  })

  it('keeps uninstall inside More and closes its menu before requesting confirmation', async () => {
    const { actions } = renderTab({ packages: [pkg()] })
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
    const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
    const more = within(detail).getByRole('button', { name: en.moreAction })
    expect(within(detail).queryByRole('button', { name: en.uninstall })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: en.uninstall })).toBeNull()
    expect(more.querySelector('[data-icon="dsw-icon-ellipsis-outline-regular"]')).not.toBeNull()
    await fireEvent.keyDown(more, { key: 'ArrowRight' })
    expect(more.getAttribute('aria-expanded')).toBe('false')
    await fireEvent.keyDown(more, { key: 'ArrowDown' })
    await fireEvent.keyDown(more, { key: 'ArrowDown' })
    expect(more.getAttribute('aria-expanded')).toBe('true')
    await fireEvent.keyDown(document, { key: 'Escape' })
    expect(more.getAttribute('aria-expanded')).toBe('false')
    await fireEvent.click(await uninstallMenu(detail))
    expect(more.getAttribute('aria-expanded')).toBe('false')
    expect(actions.uninstall).toHaveBeenCalledExactlyOnceWith('dsh-better-sidebar')
  })

  it('offers uninstall for a selected bundle that no dependency holds', async () => {
    const { actions } = renderTab({
      packages: [pkg({ name: 'dsh-retired', installed: false, removable: true, error: { code: 'operation-error', diagnostic: 'cannot resolve' } })],
    })
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-retired' }))
    const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
    await fireEvent.click(await uninstallMenu(detail, en))
    expect(actions.uninstall).toHaveBeenCalledExactlyOnceWith('dsh-retired')
  })

  it('opens an official bundle\'s page with its beta tag and no uninstall, and switches it on', async () => {
    const title = 'Voice input'
    const { actions } = renderTab({
      packages: [pkg({ name: '@deepseek-ai/dsh-experimental-voice-input-bundle', meta: { title }, installed: false, optional: true, removable: false, enabled: false })],
    })
    await fireEvent.click(screen.getByRole('button', { name: title }))
    const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
    expect(within(detail).getByText(en.statusBeta)).toBeTruthy()
    expect(within(detail).queryByRole('button', { name: en.uninstallLabel.replace('{name}', title) })).toBeNull()
    await fireEvent.click(within(detail).getByRole('switch', { name: en.enableToggle.replace('{name}', title) }))
    expect(actions.setEnabled).toHaveBeenCalledExactlyOnceWith('@deepseek-ai/dsh-experimental-voice-input-bundle', true)
  })

  it('keeps the persisted selection while marking a failed component as a problem', async () => {
    renderTab({ packages: [pkg({ name: 'cua', enabled: true, rows: [row({ phase: 'failed', diagnostic: 'native preparation unavailable' })] })] })
    await fireEvent.click(screen.getByRole('button', { name: 'cua' }))
    const detail = document.querySelector('[data-plugin-detail="cua"]') as HTMLElement
    expect(within(detail).getAllByText(en.statusProblem).length).toBeGreaterThanOrEqual(1)
    expect(within(detail).getByRole('switch', { name: en.enableToggle.replace('{name}', 'cua') }).getAttribute('aria-checked')).toBe('true')
    expect(within(detail).getByText('native preparation unavailable')).toBeTruthy()
  })

  it.each([en, zh])('marks a selected bundle the Host skipped as not running with its reason, keeping its switch on', async (dict) => {
    const name = 'dsh-late'
    const { actions, setLanguage } = renderTab({ packages: [pkg({ name, error: { code: 'incompatible-version', incompatible: [INCOMPATIBLE] } })] })
    await setLanguage(dict)
    await fireEvent.click(screen.getByRole('button', { name }))
    const card = document.querySelector(`[data-plugin-package="${name}"]`) as HTMLElement
    const detail = document.querySelector(`[data-plugin-detail="${name}"]`) as HTMLElement
    expect(card.getAttribute('data-enabled')).toBe('true')
    expect(within(detail).getByText(dict.statusNotRunning)).toBeTruthy()
    expect(within(detail).queryByText(dict.statusProblem)).toBeNull()
    const toggle = within(detail).getByRole('switch', { name: dict.enableToggle.replace('{name}', name) })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    await fireEvent.click(toggle)
    expect(actions.setEnabled).toHaveBeenCalledExactlyOnceWith(name, false)
  })

  it('keeps a selected bundle whose rows run as a problem when the Host reports an error beside them', async () => {
    renderTab({ packages: [pkg({ error: { code: 'unsupported-platform' }, rows: [row()] })] })
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
    const detail = document.querySelector('[data-plugin-detail="dsh-better-sidebar"]') as HTMLElement
    expect(within(detail).getByText(en.statusProblem)).toBeTruthy()
  })

  it('keeps a selected bundle running when only its metadata carries a diagnostic', async () => {
    const name = 'dsh-better-sidebar'
    const error = 'dsh.bundle.listedByDefault must be a boolean'
    renderTab({ packages: [pkg({ meta: { error }, rows: [row()] })] })
    await fireEvent.click(screen.getByRole('button', { name }))
    const detail = document.querySelector(`[data-plugin-detail="${name}"]`) as HTMLElement
    expect(within(detail).queryByText(en.statusNotRunning)).toBeNull()
    expect(within(detail).queryByText(en.statusProblem)).toBeNull()
    expect(within(detail).getByText(en.metadataError.replace('{error}', error))).toBeTruthy()
    expect(detail.querySelector('[data-plugin-rows]')).not.toBeNull()
  })

  it('lists the rows of a skipped layer whose patch the Host read, none of them live', async () => {
    const name = 'dsh-late'
    renderTab({ packages: [pkg({ name, error: { code: 'unsupported-platform' }, rows: [{ rowId: 'late', moduleName: name, enabled: false, phase: null }] })] })
    await fireEvent.click(screen.getByRole('button', { name }))
    const detail = document.querySelector(`[data-plugin-detail="${name}"]`) as HTMLElement
    expect(within(detail).getByText(en.statusNotRunning)).toBeTruthy()
    expect(within(detail).getAllByRole('listitem').filter(item => item.hasAttribute('data-plugin-row'))).toHaveLength(1)
  })


  it.each([
    ['@deepseek-ai/dsh-experimental-voice-input-bundle', true],
    ['@deepseek-ai/dsh-experimental-auto-review', true],
    ['@deepseek-ai/dsh-experimental-fixture-input', false],
    ['@acme/dsh-local-tools', false],
  ] as const)('localizes Host metadata for %s across sidebar rows, details, switches, and uninstall confirmation', async (name, experimental) => {
    const meta = {
      title: { en: 'Installed tools', zh: '已安装工具' },
      description: { en: 'Tools on this host.', zh: '本机工具。' },
    }
    const title = (dict: typeof en): string => dict === zh ? meta.title.zh : meta.title.en
    const description = (dict: typeof en): string => dict === zh ? meta.description.zh : meta.description.en
    const { actions, set, setLanguage } = renderTab({ packages: [pkg({ name, meta, description: 'Original metadata.' })] })
    await fireEvent.click(screen.getByRole('button', { name: title(en) }))
    const sidebarRow = () => document.querySelector(`[data-mine-group] [data-plugin-package="${name}"]`) as HTMLElement
    const detail = () => document.querySelector(`[data-plugin-detail="${name}"]`) as HTMLElement
    const assertLocalized = async (dict: typeof en) => {
      await setLanguage(dict)
      const entry = within(sidebarRow()).getByRole('button', { name: title(dict) })
      expect(entry.textContent).toBe(title(dict))
      expect(within(sidebarRow()).queryByRole('switch')).toBeNull()
      expect(within(detail()).getByRole('heading', { level: 3 }).textContent).toBe(title(dict))
      expect(within(detail()).getByText(description(dict))).toBeTruthy()
      expect(document.querySelector('[data-plugin-name]')?.textContent).toBe(name)
      expect(within(detail()).queryByText('Original metadata.')).toBeNull()
      expect(within(detail()).queryByText(dict.statusBeta) !== null).toBe(experimental)
      expect(within(detail()).getByRole('switch', { name: dict.enableToggle.replace('{name}', title(dict)) })).toBeTruthy()
      expect(await uninstallMenu(detail(), dict)).toBeTruthy()
    }
    await assertLocalized(en)
    await assertLocalized(zh)
    await fireEvent.click(within(detail()).getByRole('switch', { name: zh.enableToggle.replace('{name}', title(zh)) }))
    expect(actions.setEnabled).toHaveBeenCalledExactlyOnceWith(name, false)
    await setLanguage(en)
    await fireEvent.click(await uninstallMenu(detail(), en))
    expect(actions.uninstall).toHaveBeenCalledExactlyOnceWith(name)
    await set({ confirm: { action: 'uninstall', packageName: name } })
    for (const dict of [en, zh]) {
      await setLanguage(dict)
      expect(screen.getByRole('dialog', { name: dict.confirmUninstallTitle.replace('{name}', title(dict)) })).toBeTruthy()
    }
  })

  it('renders manifest icons for arbitrary bundles and rows, with decode fallback and source recovery', async () => {
    const icon = 'data:image/svg+xml;base64,PHN2Zy8+'
    const updatedIcon = 'data:image/png;base64,cG5n'
    const bundle = pkg({ meta: { icon }, rows: [row({ meta: { icon } }), row({ entryId: 'plain' as PluginEntryId, rowId: 'plain', moduleName: 'plain' })] })
    const { set } = renderTab({ packages: [bundle] }, { rows: new Set(['dsh-better-sidebar#sidebar']) })
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
    const sidebarImage = () => document.querySelector<HTMLImageElement>('[data-mine-group] [data-plugin-package] img')!
    const detailImage = () => document.querySelector<HTMLImageElement>('[data-plugin-detail] img')!
    expect(sidebarImage().getAttribute('src')).toBe(icon)
    expect(sidebarImage().getAttribute('alt')).toBe('')
    expect(sidebarImage().width).toBe(22)
    expect(detailImage().getAttribute('src')).toBe(icon)
    expect(detailImage().width).toBe(36)
    await fireEvent.error(sidebarImage())
    expect(document.querySelector('[data-mine-group] [data-plugin-package] img')).toBeNull()
    expect(document.querySelector('[data-mine-group] [data-plugin-package] svg')).not.toBeNull()
    await fireEvent.error(detailImage())
    expect(document.querySelector('[data-plugin-detail] > div:first-child img')).toBeNull()
    await set({ packages: [{ ...bundle, meta: { icon: updatedIcon } }] })
    expect(sidebarImage().getAttribute('src')).toBe(updatedIcon)
    expect(detailImage().getAttribute('src')).toBe(updatedIcon)
    await set({ packages: [bundle] })
    expect(detailImage().getAttribute('src')).toBe(icon)
    const rowImage = document.querySelector<HTMLImageElement>('[data-plugin-row] img')!
    expect(rowImage.getAttribute('src')).toBe(icon)
    expect(rowImage.width).toBe(30)
    expect(document.querySelector('[data-plugin-row="plain"] img')).toBeNull()
    expect(document.querySelector('[data-plugin-row="plain"] svg')).not.toBeNull()
    await fireEvent.error(rowImage)
    expect(document.querySelector('[data-plugin-row] img')).toBeNull()
    expect(document.querySelector('[data-plugin-row] svg')).not.toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: 'Configure dsh-better-sidebar' }))
    const rowDetailImage = document.querySelector<HTMLImageElement>('[data-plugin-row-detail] img')!
    expect(rowDetailImage.getAttribute('src')).toBe(icon)
    expect(rowDetailImage.width).toBe(36)
  })

  it('shows metadata diagnostics without blocking management or displaying legacy descriptions', async () => {
    const error = 'locale/zh.json: invalid title'
    const { actions, set, setLanguage } = renderTab({
      packages: [pkg({ enabled: false, description: 'Legacy description.', meta: { error } })],
    })
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
    const detail = () => document.querySelector('[data-plugin-detail]') as HTMLElement
    expect(within(detail()).getByText(en.metadataError.replace('{error}', error))).toBeTruthy()
    expect(screen.queryByText('Legacy description.')).toBeNull()
    const enable = within(detail()).getByRole('switch', { name: en.enableToggle.replace('{name}', 'dsh-better-sidebar') })
    expect(enable).toHaveProperty('disabled', false)
    await fireEvent.click(enable)
    expect(actions.setEnabled).toHaveBeenCalledExactlyOnceWith('dsh-better-sidebar', true)
    const uninstall = await uninstallMenu(detail(), en)
    expect(uninstall).toHaveProperty('disabled', false)
    await fireEvent.click(uninstall)
    expect(actions.uninstall).toHaveBeenCalledExactlyOnceWith('dsh-better-sidebar')

    await setLanguage(zh)
    expect(within(detail()).getByText(zh.metadataError.replace('{error}', error))).toBeTruthy()
    await set({ packages: [pkg({ meta: { title: 'Literal title', description: { en: 'English fallback.' } } })] })
    expect(within(detail()).getByRole('heading', { level: 3 }).textContent).toBe('Literal title')
    expect(within(detail()).getByText('English fallback.')).toBeTruthy()
    expect(document.querySelector('[data-package-meta-error]')).toBeNull()
  })

  it.each<{
    field: string
    meta: NonNullable<PackageView['meta']>
    englishTitle: string
    chineseTitle: string
    englishDescription?: string
    chineseDescription: string
  }>([
    {
      field: 'title',
      meta: { title: { en: '@acme/dsh-sidebar', zh: '侧栏套件' }, description: 'Package description.' },
      englishTitle: '@acme/dsh-sidebar', chineseTitle: '侧栏套件',
      englishDescription: 'Package description.', chineseDescription: 'Package description.',
    },
    {
      field: 'description',
      meta: { title: { en: 'English title' }, description: { en: '', zh: '中文套件说明。' } },
      englishTitle: 'English title', chineseTitle: 'English title', chineseDescription: '中文套件说明。',
    },
  ])('resolves bundle $field independently and hides empty descriptions on sidebar rows and details', async ({ meta, englishTitle, chineseTitle, englishDescription, chineseDescription }) => {
    const { setLanguage } = renderTab({ packages: [pkg({ name: '@acme/dsh-sidebar', meta })] })
    await fireEvent.click(screen.getByRole('button', { name: englishTitle }))
    const languages = [
      { dict: en, title: englishTitle, description: englishDescription },
      { dict: zh, title: chineseTitle, description: chineseDescription },
      { dict: en, title: englishTitle, description: englishDescription },
    ]
    const detail = () => document.querySelector('[data-plugin-detail="@acme/dsh-sidebar"]') as HTMLElement
    for (const { dict, title, description } of languages) {
      await setLanguage(dict)
      const row = within(document.querySelector('[data-mine-group="installed"]') as HTMLElement).getByRole('button', { name: title })
      expect(row.textContent).toBe(title)
      expect(within(detail()).getByRole('heading', { level: 3 }).textContent).toBe(title)
      if (description === undefined) {
        expect(screen.queryByText(chineseDescription)).toBeNull()
        expect(screen.queryByText(dict === zh ? '暂无描述。' : 'No description.')).toBeNull()
      } else {
        expect(within(detail()).getByText(description)).toBeTruthy()
      }
    }
  })

  it('resolves row fields independently from bundle metadata and preserves subpath specifiers', async () => {
    const rows = [
      row({ moduleName: '@acme/dsh-sidebar/navigation', meta: { description: { en: 'Navigation description.' } } }),
      row({
        rowId: 'theme', entryId: 'include:theme' as PluginEntryId, moduleName: '@acme/dsh-theme/client',
        meta: { title: { en: '@acme/dsh-theme', zh: '主题插件' }, description: { en: '', zh: '中文主题说明。' } },
      }),
    ]
    const { actions, setLanguage } = renderTab(
      { packages: [pkg({ meta: { title: 'Bundle title', description: 'Bundle description.' }, rows })] },
      { rows: new Set(['dsh-better-sidebar#theme']) },
      { 'plugins.row.config:dsh-better-sidebar#theme': view => view === 'page' ? h("form", { "aria-label": "theme settings" }) : null },
    )
    await fireEvent.click(screen.getByRole('button', { name: 'Bundle title' }))
    expect(screen.getByRole('switch', { name: en.partToggle.replace('{name}', '@acme/dsh-sidebar/navigation') })).toBeTruthy()
    expect(screen.getByRole('switch', { name: en.partToggle.replace('{name}', '@acme/dsh-theme') })).toBeTruthy()
    expect(screen.queryByText('中文主题说明。')).toBeNull()
    await setLanguage(zh)
    const navigation = document.querySelector('[data-plugin-row="include:sidebar"]') as HTMLElement
    expect(within(navigation).getByText('Navigation description.')).toBeTruthy()
    expect(within(navigation).queryByText('Bundle title')).toBeNull()
    expect(within(navigation).queryByText('Bundle description.')).toBeNull()
    await fireEvent.click(within(navigation).getByRole('switch', { name: zh.partToggle.replace('{name}', '@acme/dsh-sidebar/navigation') }))
    expect(actions.setRowEnabled).toHaveBeenCalledExactlyOnceWith('include:sidebar', false)
    expect(screen.getByText('中文主题说明。')).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: zh.configureRow.replace('{name}', '主题插件') }))
    expect(document.querySelector('[data-plugin-row-detail]')?.getAttribute('data-plugin-row-detail')).toBe('dsh-better-sidebar#theme')
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('主题插件')
    expect(screen.getByText('中文主题说明。')).toBeTruthy()
    await setLanguage(en)
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('@acme/dsh-theme')
    expect(screen.getByText('@acme/dsh-theme/client')).toBeTruthy()
    expect(screen.getByText('theme')).toBeTruthy()
    expect(screen.queryByText('中文主题说明。')).toBeNull()
    expect(screen.getByRole('form', { name: 'theme settings' })).toBeTruthy()
  })

  it('shows a row id only once when it is the localized title in lists and configuration pages', async () => {
    const moduleName = '@acme/dsh-sidebar/navigation'
    const { setLanguage } = renderTab(
      { packages: [pkg({ rows: [row({ moduleName, meta: { title: { en: 'Sidebar component', zh: 'sidebar' } } })] })] },
      { rows: new Set(['dsh-better-sidebar#sidebar']) },
      { 'plugins.row.config:dsh-better-sidebar#sidebar': view => view === 'page' ? h("form", { "aria-label": "sidebar settings" }) : null },
    )
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
    const listed = document.querySelector('[data-plugin-row="include:sidebar"]') as HTMLElement
    expect(within(listed).getByText('Sidebar component')).toBeTruthy()
    expect(within(listed).getByText('sidebar', { selector: 'code' })).toBeTruthy()
    await setLanguage(zh)
    expect(within(listed).getAllByText('sidebar')).toHaveLength(1)
    expect(within(listed).queryByText('sidebar', { selector: 'code' })).toBeNull()
    expect(within(listed).getByText(moduleName, { selector: 'code' })).toBeTruthy()

    await fireEvent.click(within(listed).getByRole('button', { name: zh.configureRow.replace('{name}', 'sidebar') }))
    const detail = document.querySelector('[data-plugin-row-detail="dsh-better-sidebar#sidebar"]') as HTMLElement
    expect(within(detail).getByRole('heading', { level: 3 }).textContent).toBe('sidebar')
    expect(within(detail).getAllByText('sidebar')).toHaveLength(1)
    expect(within(detail).queryByText('sidebar', { selector: 'code' })).toBeNull()
    expect(within(detail).getByText(moduleName, { selector: 'code' })).toBeTruthy()
    expect(within(detail).getByRole('form', { name: 'sidebar settings' })).toBeTruthy()
    await setLanguage(en)
    expect(within(detail).getByRole('heading', { level: 3 }).textContent).toBe('Sidebar component')
    expect(within(detail).getByText('sidebar', { selector: 'code' })).toBeTruthy()
  })

  it('translates row text, searches every declared language and technical identities, and keeps configuration keys unchanged', async () => {
    const error = 'locale/zh.json: invalid description'
    const localized = row({
      moduleName: '@acme/dsh-sidebar-widget',
      meta: {
        title: { en: 'Sidebar component', zh: '导航组件' },
        description: { en: 'Sidebar navigation', zh: '侧边导航' },
        error,
      },
    })
    const rows = [localized, ...Array.from({ length: 10 }, (_, index) => row({
      rowId: `extra-${String(index)}`, entryId: `include:extra-${String(index)}` as PluginEntryId, moduleName: '@acme/other',
      ...index === 0 ? { meta: { title: 'Plain extra row' } } : {},
    }))]
    const { actions, setLanguage } = renderTab(
      { packages: [pkg({ meta: { title: { en: 'Personal tools', zh: '个人工具' } }, rows })] },
      { rows: new Set(['dsh-better-sidebar#sidebar']) },
      { 'plugins.row.config:dsh-better-sidebar#sidebar': view => view === 'summary' ? 'Config summary' : h("form", { "aria-label": "row settings" }) },
    )
    await fireEvent.click(screen.getByRole('button', { name: 'Personal tools' }))
    await setLanguage(zh)
    const search = screen.getByRole('searchbox', { name: zh.partsFilter })
    for (const query of ['导航组件', '侧边导航', 'sidebar', '@acme/dsh-sidebar-widget']) {
      await fireEvent.change(search, { target: { value: query } })
      expect(document.querySelectorAll('[data-plugin-row]')).toHaveLength(1)
      expect(screen.getByRole('button', { name: zh.configureRow.replace('{name}', '导航组件') })).toBeTruthy()
    }
    // A literal title remains matchable alongside the translated ones.
    await fireEvent.change(search, { target: { value: 'Plain extra row' } })
    expect(document.querySelectorAll('[data-plugin-row]')).toHaveLength(1)
    expect(document.querySelector('[data-plugin-row="include:extra-0"]')).toBeTruthy()
    await fireEvent.change(search, { target: { value: '' } })
    expect(screen.getByText('sidebar')).toBeTruthy()
    expect(screen.getByText('@acme/dsh-sidebar-widget')).toBeTruthy()
    expect(screen.getByText('侧边导航')).toBeTruthy()
    expect(screen.getByText(zh.metadataError.replace('{error}', error))).toBeTruthy()
    const toggle = screen.getByRole('switch', { name: zh.partToggle.replace('{name}', '导航组件') })
    expect(toggle).toHaveProperty('disabled', false)
    await fireEvent.click(toggle)
    expect(actions.setRowEnabled).toHaveBeenCalledExactlyOnceWith('include:sidebar', false)

    // The Chinese page still finds the row by its English title.
    await fireEvent.change(search, { target: { value: 'Sidebar component' } })
    expect(document.querySelectorAll('[data-plugin-row]')).toHaveLength(1)
    await fireEvent.change(search, { target: { value: 'no such row' } })
    expect(screen.getByText(zh.partsFilterEmpty)).toBeTruthy()
    await fireEvent.change(search, { target: { value: 'Sidebar component' } })
    await setLanguage(en)
    for (const query of ['导航组件', '侧边导航']) {
      await fireEvent.change(search, { target: { value: query } })
      expect(document.querySelectorAll('[data-plugin-row]')).toHaveLength(1)
      expect(screen.getByRole('button', { name: en.configureRow.replace('{name}', 'Sidebar component') })).toBeTruthy()
    }
    await fireEvent.change(search, { target: { value: 'Sidebar component' } })
    expect(screen.getByRole('button', { name: en.configureRow.replace('{name}', 'Sidebar component') })).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: en.configureRow.replace('{name}', 'Sidebar component') }))
    expect(document.querySelector('[data-plugin-row-detail]')?.getAttribute('data-plugin-row-detail')).toBe('dsh-better-sidebar#sidebar')
    expect(screen.getByRole('form', { name: 'row settings' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Sidebar component')
    expect(screen.getByText('Sidebar navigation')).toBeTruthy()
    expect(screen.queryByText('Config summary')).toBeNull()
    await setLanguage(zh)
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('导航组件')
    expect(screen.getByText('侧边导航')).toBeTruthy()
    expect(screen.getByText('sidebar')).toBeTruthy()
    expect(screen.getByText('@acme/dsh-sidebar-widget')).toBeTruthy()
    expect(screen.getByText(zh.metadataError.replace('{error}', error))).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: zh.backToPackage.replace('{name}', '个人工具') }))
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('个人工具')
  })

  describe('plugin settings pages', async () => {
    it('shows a settings page on the row whose module registered it, and its close returns to the bundle', async () => {
      renderTab(
        { packages: [pkg({ rows: [row(), row({ rowId: 'other', entryId: 'include:other' as PluginEntryId, moduleName: 'dsh-other' })] })] },
        { sections: [{ id: 'sidebar-settings', label: 'Sidebar settings', module: 'dsh-better-sidebar' }] },
        { 'settings.section:sidebar-settings': (_view, owner) => (
          h("button", { type: "button", onClick: (owner as SettingsSectionOwnerProps).close }, ["Leave settings"])
        ) },
      )
      await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
      expect(screen.queryByRole('button', { name: en.configureRow.replace('{name}', 'dsh-other') })).toBeNull()
      await fireEvent.click(screen.getByRole('button', { name: en.configureRow.replace('{name}', 'dsh-better-sidebar') }))
      const detail = document.querySelector('[data-plugin-row-detail="dsh-better-sidebar#sidebar"]') as HTMLElement
      await fireEvent.click(within(detail).getByRole('button', { name: 'Leave settings' }))
      expect(document.querySelector('[data-plugin-row-detail]')).toBeNull()
      expect(screen.getByRole('button', { name: en.configureRow.replace('{name}', 'dsh-better-sidebar') })).toBeTruthy()
    })

    it('keeps a row\'s own configuration instead of its settings page, and lists no unclaimed page', async () => {
      renderTab(
        { packages: [pkg({ rows: [row()] })] },
        {
          rows: new Set(['dsh-better-sidebar#sidebar']),
          sections: [
            { id: 'sidebar-settings', label: 'Sidebar settings', module: 'dsh-better-sidebar' },
            { id: 'loose', label: 'Loose settings', module: '@acme/loose' },
          ],
        },
        {
          'plugins.row.config:dsh-better-sidebar#sidebar': view => view === 'page' ? h("form", { "aria-label": "own form" }) : null,
          'settings.section:sidebar-settings': () => h("form", { "aria-label": "mirrored form" }),
          'settings.section:loose': () => h("form", { "aria-label": "loose form" }),
        },
      )
      expect(screen.queryByText('Loose settings')).toBeNull()
      await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
      await fireEvent.click(screen.getByRole('button', { name: en.configureRow.replace('{name}', 'dsh-better-sidebar') }))
      expect(screen.getByRole('form', { name: 'own form' })).toBeTruthy()
      expect(screen.queryByRole('form', { name: 'mirrored form' })).toBeNull()
      expect(screen.queryByRole('form', { name: 'loose form' })).toBeNull()
    })

    it('shows a settings page the bundle package registered on the bundle page when no row is that package', async () => {
      renderTab(
        { packages: [pkg({ rows: [row({ moduleName: 'dsh-other' })] })] },
        { sections: [{ id: 'bundle-settings', label: 'Bundle settings', module: 'dsh-better-sidebar' }] },
        { 'settings.section:bundle-settings': (_view, owner) => (
          h("button", { type: "button", onClick: (owner as SettingsSectionOwnerProps).close }, ["Leave bundle settings"])
        ) },
      )
      await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
      expect(screen.queryByRole('button', { name: en.configureRow.replace('{name}', 'dsh-other') })).toBeNull()
      await fireEvent.click(screen.getByRole('button', { name: 'Leave bundle settings' }))
      expect(screen.getByRole('button', { name: 'dsh-better-sidebar' })).toBeTruthy()
    })

    it('keeps a bundle\'s own configuration instead of the settings page its package registered', async () => {
      renderTab(
        { packages: [pkg({ rows: [row({ moduleName: 'dsh-other' })] })] },
        { bundles: new Set(['dsh-better-sidebar']), sections: [{ id: 'bundle-settings', label: 'Bundle settings', module: 'dsh-better-sidebar' }] },
        {
          'plugins.bundle.config:dsh-better-sidebar': () => h("form", { "aria-label": "bundle form" }),
          'settings.section:bundle-settings': () => h("form", { "aria-label": "mirrored bundle form" }),
        },
      )
      await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
      expect(screen.getByRole('form', { name: 'bundle form' })).toBeTruthy()
      expect(screen.queryByRole('form', { name: 'mirrored bundle form' })).toBeNull()
    })
  })

  describe('configuration pages', async () => {
    const bodies: SlotBodies = {
      'plugins.item:bash': view => view === 'summary' ? 'Limits every command.' : h("form", { "aria-label": "bash form" }),
      'plugins.bundle.config:dsh-better-sidebar': view => view === 'page' ? h("form", { "aria-label": "sidebar form" }) : null,
      'plugins.row.config:dsh-better-sidebar#sidebar': view => view === 'summary' ? 'The sidebar row.' : h("form", { "aria-label": "row form" }),
    }

    it('keeps built-in controls in the detail header and draws the profile icon in navigation', async () => {
      const icon = 'data:image/svg+xml;base64,PHN2Zy8+'
      renderTab(
        { packages: [pkg({ rows: [row({ rowId: 'ui-cua', meta: { icon } })] })] },
        { items: [{ id: 'ui-cua', label: 'Computer use' }, { id: 'bash', label: 'Shell' }] },
        { ...bodies, 'plugins.item:ui-cua': view => view === 'summary' ? 'Operate apps.' : h("form", { "aria-label": "cua form" }),
          'plugins.item.control:ui-cua': () => h("button", { type: "button" }, ["Toggle Computer use"]) },
      )
      const card = document.querySelector('[data-plugin-item="ui-cua"]') as HTMLElement
      expect(within(card).queryByRole('button', { name: 'Toggle Computer use' })).toBeNull()
      expect(card.querySelector('img')?.getAttribute('src')).toBe(icon)
      const shell = document.querySelector('[data-plugin-item="bash"]') as HTMLElement
      expect(shell.querySelector('img')).toBeNull()
      await fireEvent.click(within(card).getByRole('button', { name: 'Computer use' }))
      const detail = document.querySelector('[data-plugin-item-detail="ui-cua"]') as HTMLElement
      expect(within(detail).getByRole('button', { name: 'Toggle Computer use' })).toBeTruthy()
      expect(detail.querySelector('img')?.getAttribute('src')).toBe(icon)
      expect(within(detail).getByRole('form', { name: 'cua form' })).toBeTruthy()
    })

    it('groups installed bundles, built-in settings, and expandable official extensions in place', async () => {
      const team = '@deepseek-ai/dsh-experimental-voice-input-bundle'
      renderTab(
        { packages: [
          pkg({ name: '@deepseek-ai/dsh-experimental-badge-skill-bundle', official: true, enabled: false }),
          pkg({ name: '@deepseek-ai/dsh-experimental-voice-input-bundle', installed: false, optional: true, removable: false, enabled: false }),
          pkg({ name: '@deepseek-ai/dsh-subagent-claude-code', official: true, availability: 'missing', installed: false, enabled: false }),
          pkg({ name: '@deepseek-ai/dsh-subagent-codex', official: true, enabled: false }),
          pkg({ name: '@deepseek-ai/dsh-experimental-tool-worktree', official: true, enabled: false }),
          pkg({ name: '@deepseek-ai/dsh-experimental-session-search', installed: false, optional: true, enabled: false, listedByDefault: false }),
          pkg({ name: '@acme/new-official', official: true }),
          pkg(),
        ] },
        { items: [{ id: 'bash', label: 'Shell' }] },
        bodies,
      )
      const installed = document.querySelector('[data-mine-group="installed"]') as HTMLElement
      const builtin = document.querySelector('[data-mine-group="builtin"]') as HTMLElement
      const experimental = document.querySelector('[data-mine-group="experimental"]') as HTMLElement
      expect([...document.querySelectorAll('[data-mine-group]')].map(group => group.getAttribute('data-mine-group')))
        .toEqual(['installed', 'builtin', 'experimental'])
      expect([...installed.querySelectorAll('[data-plugin-package]')].map(card => card.getAttribute('data-plugin-package')))
        .toEqual(['dsh-better-sidebar'])
      expect([...builtin.querySelectorAll('[data-plugin-item]')].map(card => card.getAttribute('data-plugin-item')))
        .toEqual(['bash'])
      expect(within(builtin).queryByRole('switch', { name: en.enableToggle.replace('{name}', 'Shell') })).toBeNull()
      expect(within(experimental).getByRole('heading', { name: en.extensionsTitle })).toBeTruthy()
      expect([...experimental.querySelectorAll('[data-plugin-package]')].map(card => card.getAttribute('data-plugin-package')))
        .toEqual(['@deepseek-ai/dsh-experimental-voice-input-bundle', '@acme/new-official'])
      expect(document.querySelector('[data-plugin-count]')).toBeNull()

      await fireEvent.click(within(experimental).getByRole('button', { name: en.mineExpandMore.replace('{count}', '3') }))
      expect([...experimental.querySelectorAll('[data-plugin-package]')].map(card => card.getAttribute('data-plugin-package')))
        .toEqual([team, '@acme/new-official', '@deepseek-ai/dsh-experimental-badge-skill-bundle', '@deepseek-ai/dsh-subagent-codex', '@deepseek-ai/dsh-subagent-claude-code'])
      await fireEvent.click(within(experimental).getByRole('button', { name: en.mineCollapse }))
      expect([...experimental.querySelectorAll('[data-plugin-package]')].map(card => card.getAttribute('data-plugin-package')))
        .toEqual([team, '@acme/new-official'])

      await fireEvent.click(within(builtin).getByRole('button', { name: 'Shell' }))
      const itemDetail = document.querySelector('[data-plugin-item-detail="bash"]') as HTMLElement
      expect(within(itemDetail).getByRole('heading', { level: 3 }).textContent).toBe('Shell')
      expect(within(itemDetail).getByText('Limits every command.')).toBeTruthy()
      expect(within(itemDetail).getByRole('form', { name: 'bash form' })).toBeTruthy()
    })

    it.each([false, true])('shows one forge entry and hides the standalone worktree entry when enabled is %s', async (enabled) => {
      const forge = '@deepseek-ai/dsh-experimental-forge-bundle'
      const worktree = '@deepseek-ai/dsh-experimental-tool-worktree'
      renderTab({ packages: [
        pkg({ name: '@deepseek-ai/dsh-experimental-voice-input-bundle', official: true }),
        pkg({ name: forge, official: true, enabled }),
        pkg({ name: worktree, official: true, enabled }),
      ] })
      expect(document.querySelectorAll(`[data-plugin-package="${forge}"]`)).toHaveLength(1)
      expect(document.querySelector(`[data-plugin-package="${worktree}"]`)).toBeNull()
    })

    it.each([
      '@deepseek-ai/dsh-experimental-session-search',
      '@acme/shipped-exploration',
    ])('omits %s from default lists while retaining explicit profile selections and installations', async (name) => {
      const entry = pkg({ name, installed: false, optional: true, removable: false, enabled: false, listedByDefault: false })
      const other = pkg({ name: '@deepseek-ai/dsh-experimental-voice-input-bundle', installed: false, optional: true, enabled: false })
      const { actions, set, setLanguage } = renderTab({ packages: [other, entry] })
      const row = () => document.querySelector(`[data-plugin-package="${name}"]`)
      for (const dict of [en, zh]) {
        await setLanguage(dict)
        expect(row()).toBeNull()
      }
      await setLanguage(en)
      await set({ packages: [other, { ...entry, enabled: true }] })
      expect(row()).not.toBeNull()
      await fireEvent.click(screen.getByRole('button', { name }))
      const detail = document.querySelector(`[data-plugin-detail="${name}"]`) as HTMLElement
      await fireEvent.click(within(detail).getByRole('switch', { name: en.enableToggle.replace('{name}', name) }))
      expect(actions.setEnabled).toHaveBeenCalledExactlyOnceWith(name, false)
      await set({ packages: [other, entry] })
      expect(row()).toBeNull()
      expect(document.querySelector('[data-plugin-detail]')).toBeNull()
      await set({ packages: [other, { ...entry, installed: true, availability: 'profile' }] })
      expect(row()).not.toBeNull()
    })


    it.each([
      '@deepseek-ai/dsh-experimental-session-titles-bundle',
    ])('pins selected %s in its sidebar group and retains selection across React remounts', async (name) => {
      const voice = '@deepseek-ai/dsh-experimental-voice-input-bundle'
      const b = renderTab({ packages: [pkg({ name: voice, official: true }), pkg({ name, official: true, enabled: false })] })
      const experimental = () => document.querySelector('[data-mine-group="experimental"]') as HTMLElement
      expect(document.querySelector(`[data-plugin-package="${name}"]`)).toBeNull()
      await fireEvent.click(within(experimental()).getByRole('button', { name: en.mineExpandMore.replace('{count}', '1') }))
      await fireEvent.click(within(experimental()).getByRole('button', { name }))
      expect(document.querySelector(`[data-plugin-detail="${name}"]`)).not.toBeNull()
      await b.hidePage()
      await b.showPage()
      expect(document.querySelector(`[data-plugin-detail="${name}"]`)).not.toBeNull()
      expect(document.querySelector(`[data-plugin-package="${name}"]`)).not.toBeNull()
    })

    it.each([
      '@deepseek-ai/dsh-experimental-inspector-profile',
    ])('pins enabled %s onto the collapsed experimental group and folds it back when disabled', async (first) => {
      const team = '@deepseek-ai/dsh-experimental-voice-input-bundle'
      const second = '@deepseek-ai/dsh-experimental-cot-translation-bundle'
      const third = '@deepseek-ai/dsh-subagent-codex'
      const entry = (name: string, enabled: boolean): PackageView => pkg({ name, official: true, enabled })
      const b = renderTab({ packages: [entry(second, true), entry(team, true), entry(first, false), entry(third, false)] })
      const rows = (): (string | null)[] => {
        const list = document.querySelector('[data-mine-group="experimental"]') as HTMLElement
        return [...list.querySelectorAll('[data-plugin-package]')].map(card => card.getAttribute('data-plugin-package'))
      }
      expect(rows()).toEqual([team, second])
      await fireEvent.click(within(document.querySelector('[data-mine-group="experimental"]') as HTMLElement)
        .getByRole('button', { name: en.mineExpandMore.replace('{count}', '2') }))
      expect(rows()).toEqual([team, first, second, third])
      await fireEvent.click(screen.getByRole('button', { name: first }))
      await fireEvent.click(within(document.querySelector(`[data-plugin-detail="${first}"]`) as HTMLElement)
        .getByRole('switch', { name: en.enableToggle.replace('{name}', first) }))
      expect(b.actions.setEnabled).toHaveBeenCalledWith(first, true)
      await b.set({ packages: [entry(second, true), entry(team, true), entry(first, true), entry(third, false)] })
      expect(rows()).toEqual([team, first, second, third])
      await fireEvent.click(within(document.querySelector('[data-mine-group="experimental"]') as HTMLElement)
        .getByRole('button', { name: en.mineCollapse }))
      expect(rows()).toEqual([team, first, second])
      await fireEvent.click(screen.getByRole('button', { name: team }))
      await b.set({ packages: [entry(second, true), entry(team, true), entry(first, false), entry(third, false)] })
      expect(rows()).toEqual([team, second])
    })

    it('starts on the default list view with empty detail tabs when the navigation store is recreated', async () => {
      const first = createNavigationStore().create()
      first.actions.setDetailTab('dsh-better-sidebar', 'overview')
      expect(createNavigationStore().create().getSnapshot()).toEqual({
        tab: 'installed', view: { kind: 'list' }, detailTabs: {}, expandedGroups: [], navScrollTop: 0, detailScrollTop: 0, sidebarWidth: null,
      })
    })

    it('counts an official plugin as content: the empty line waits for a page with nothing at all', async () => {
      renderTab({ packages: [] }, { items: [{ id: 'bash', label: 'Shell' }] }, bodies)
      expect(screen.queryByText(en.empty)).toBeNull()
      expect(screen.getByRole('button', { name: 'Shell' })).toBeTruthy()
      expect(document.querySelector('[data-plugin-item-detail="bash"]')).toBeNull()
      expect(screen.getByText(en.mineSelectTitle)).toBeTruthy()
      await fireEvent.click(screen.getByRole('button', { name: 'Shell' }))
      expect(document.querySelector('[data-plugin-item-detail="bash"]')).not.toBeNull()
    })

    it('gives an official plugin without artwork of its own the default artwork', async () => {
      renderTab({ packages: [] }, { items: [{ id: 'custom-tool', label: 'Custom' }] })
      const card = document.querySelector('[data-plugin-item="custom-tool"]') as HTMLElement
      const stops = [...card.querySelectorAll('stop')].map(stop => stop.getAttribute('stop-color'))
      expect(stops).toEqual(['#54ECE7', '#658EFF'])
    })

    it('renders a bundle\'s own configuration on its page, and no configure control on a row without one', async () => {
      renderTab({ packages: [pkg({ rows: [row()] })] }, { bundles: new Set(['dsh-better-sidebar']) }, bodies)
      await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
      const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
      expect(within(detail).getByRole('form', { name: 'sidebar form' })).toBeTruthy()
      expect(within(detail).queryByRole('button', { name: en.configureRow.replace('{name}', 'dsh-better-sidebar') })).toBeNull()
    })

    it.each([false, true])('opens row configuration and returns to the bundle page (official: %s)', async (official) => {
      const theme = row({ rowId: 'theme', moduleName: 'dsh-better-sidebar/theme', entryId: 'include:theme' as PluginEntryId })
      renderTab({ packages: [pkg({ official, rows: [row(), theme] })] }, { rows: new Set(['dsh-better-sidebar#sidebar']) }, bodies)
      await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
      expect(screen.queryByRole('button', { name: en.configureRow.replace('{name}', 'dsh-better-sidebar/theme') })).toBeNull()
      await fireEvent.click(screen.getByRole('button', { name: en.configureRow.replace('{name}', 'dsh-better-sidebar') }))
      const page = document.querySelector('[data-plugin-row-detail="dsh-better-sidebar#sidebar"]') as HTMLElement
      expect(within(page).getByRole('heading', { level: 3 }).textContent).toBe('dsh-better-sidebar')
      expect(within(page).getByText('dsh-better-sidebar', { selector: 'code' })).toBeTruthy()
      expect(within(page).getByText('sidebar', { selector: 'code' })).toBeTruthy()
      expect(within(page).getByText('The sidebar row.')).toBeTruthy()
      expect(within(page).getByRole('form', { name: 'row form' })).toBeTruthy()
      await fireEvent.click(within(page).getByRole('button', { name: en.backToPackage.replace('{name}', 'dsh-better-sidebar') }))
      expect(document.querySelector('[data-plugin-row-detail]')).toBeNull()
      expect(document.querySelector('[data-plugin-detail="dsh-better-sidebar"]')).toBeTruthy()
    })
  })

  describe('detail contributions', async () => {
    const subjects: PluginsSubject[] = []
    const label = (owner: unknown): string => {
      const subject = subjectOf(owner)
      if (subject === undefined) return 'none'
      subjects.push(subject)
      if (subject.kind === 'bundle') return `bundle ${subject.pkg.name}`
      if (subject.kind === 'row') return `row ${subject.pkg.name}#${subject.row.rowId}`
      return `item ${subject.id}`
    }
    const bodies: SlotBodies = {
      'plugins.item:bash': view => view === 'summary' ? 'Limits every command.' : h("form", { "aria-label": "bash form" }),
      'plugins.bundle.settings:': (_view, owner) => h("section", { "aria-label": `settings ${label(owner)}` }),
      'plugins.row.config:dsh-better-sidebar#sidebar': view => view === 'summary' ? 'The sidebar row.' : h("form", { "aria-label": "row form" }),
      'plugins.detail.actions:': (_view, owner) => h("button", { type: "button" }, [`act ${label(owner)}`]),
      'plugins.detail.badge:': (_view, owner) => h("span", null, [`badge ${label(owner)}`]),
      'plugins.detail.section:': (_view, owner) => h("section", { "aria-label": `section ${label(owner)}` }),
    }

    it('keeps additional settings inside the bundle Settings tab between its form and components', async () => {
      const name = 'dsh-better-sidebar'
      const { setDetails } = renderTab({ packages: [pkg({ rows: [row()] })] }, { bundles: new Set([name]) }, {
        ...bodies,
        [`plugins.bundle.config:${name}`]: () => h("form", { "aria-label": "bundle form" }),
      })
      await setDetails({
        [bundleDetailKey(name, '0.16.0', 'en')]: { status: 'ready', detail: { status: 'found', origin: 'locale', path: 'README.md', markdown: '# Overview' } },
      })
      await fireEvent.click(screen.getByRole('button', { name }))
      const panel = screen.getByRole('tabpanel', { name: en.unifiedSettings })
      const settings = within(panel).getByRole('region', { name: `settings bundle ${name}` })
      const form = within(panel).getByRole('form', { name: 'bundle form' })
      const rows = within(panel).getByRole('heading', { name: en.partsLabel })
      expect(form.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(settings.compareDocumentPosition(rows) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      await fireEvent.click(screen.getByRole('tab', { name: en.unifiedOverview }))
      expect(screen.queryByRole('region', { name: `settings bundle ${name}` })).toBeNull()
      expect(screen.getByRole('region', { name: `section bundle ${name}` })).toBeTruthy()
    })

    it('renders the contributed actions, badges, and sections on each page, told what the page is about', async () => {
      renderTab(
        { packages: [pkg({ rows: [row()] })] },
        { items: [{ id: 'bash', label: 'Shell' }], rows: new Set(['dsh-better-sidebar#sidebar']) },
        bodies,
      )
      // Sidebar rows themselves omit detail slot contributions.
      expect(within(document.querySelector('[data-mine-group="installed"]') as HTMLElement).queryByRole('button', { name: /^act / })).toBeNull()

      await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
      const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
      const act = within(detail).getByRole('button', { name: 'act bundle dsh-better-sidebar' })
      expect(within(detail).getByText('badge bundle dsh-better-sidebar')).toBeTruthy()
      const section = within(detail).getByRole('region', { name: 'section bundle dsh-better-sidebar' })
      // The contributed actions sit at the end of the actions row (after the page's own switch); sections after rows.
      const toggle = within(detail).getByRole('switch', { name: en.enableToggle.replace('{name}', 'dsh-better-sidebar') })
      expect(toggle.compareDocumentPosition(act) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      const rows = detail.querySelector('[data-plugin-rows]') as HTMLElement
      expect(rows.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      // A contribution sees the bundle's facts, not the page's own state.
      expect(subjects.at(-1)).toEqual({
        kind: 'bundle',
        pkg: { name: 'dsh-better-sidebar', version: '0.16.0', installed: true, official: false, availability: 'profile', enabled: true, rows: [{ rowId: 'sidebar', moduleName: 'dsh-better-sidebar', enabled: true }] },
      })

      await fireEvent.click(screen.getByRole('button', { name: en.configureRow.replace('{name}', 'dsh-better-sidebar') }))
      const page = document.querySelector('[data-plugin-row-detail]') as HTMLElement
      expect(within(page).getByRole('button', { name: 'act row dsh-better-sidebar#sidebar' })).toBeTruthy()
      expect(within(page).getByText('badge row dsh-better-sidebar#sidebar')).toBeTruthy()
      expect(within(page).getByRole('region', { name: 'section row dsh-better-sidebar#sidebar' })).toBeTruthy()
      expect(subjects.at(-1)).toMatchObject({ kind: 'row', row: { rowId: 'sidebar', moduleName: 'dsh-better-sidebar', enabled: true } })
      await fireEvent.click(within(page).getByRole('button', { name: en.backToPackage.replace('{name}', 'dsh-better-sidebar') }))

      await fireEvent.click(screen.getByRole('button', { name: 'Shell' }))
      const item = document.querySelector('[data-plugin-item-detail="bash"]') as HTMLElement
      expect(within(item).getByRole('button', { name: 'act item bash' })).toBeTruthy()
      expect(within(item).getByText('badge item bash')).toBeTruthy()
      expect(within(item).getByRole('region', { name: 'section item bash' })).toBeTruthy()
      expect(within(item).getByRole('form', { name: 'bash form' })).toBeTruthy()
    })

    it('leaves the version out of a bundle the Host reports none for', async () => {
      const unversioned: PackageView = { name: 'dsh-better-sidebar', installed: true, official: false, availability: 'profile', optional: false, removable: true, enabled: true, rows: [] }
      renderTab({ packages: [unversioned] }, {}, bodies)
      await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
      expect(subjects.at(-1)).toEqual({ kind: 'bundle', pkg: { name: 'dsh-better-sidebar', installed: true, official: false, availability: 'profile', enabled: true, rows: [] } })
    })
  })

  it('preserves the full package name and description for a third-party scope', async () => {
    const name = '@acme/dsh-experimental-agent-team-profile'
    const { setLanguage } = renderTab({ packages: [pkg({ name, meta: { description: { en: 'Third-party description.' } } })] })
    await setLanguage(zh)
    await fireEvent.click(screen.getByRole('button', { name }))
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe(name)
    expect(screen.getByText('Third-party description.')).toBeTruthy()
    expect(document.querySelector('[data-plugin-name]')?.textContent).toBe(name)
  })

  it.each([
    { locale: en, placeholder: 'for example dsh-plugin-whale-pet' },
    { locale: zh, placeholder: '例如 dsh-plugin-whale-pet' },
  ])('uses the package example in $placeholder and the install guide', async ({ locale, placeholder }) => {
    const { actions, setLanguage } = renderTab({ install: { ...IDLE_INSTALL, open: true } })
    await setLanguage(locale)
    expect(screen.getByPlaceholderText(placeholder)).toBeTruthy()
    expect(screen.getByText(locale.installUpgradeNotice)).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: locale.installGuideToggle }))
    expect(screen.getByText('dsh-plugin-whale-pet')).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: locale.installGuideFillAria.replace('{example}', 'dsh-plugin-whale-pet') }))
    expect(actions.editInstallSpec).toHaveBeenCalledExactlyOnceWith('dsh-plugin-whale-pet')
  })

  it.each([
    { example: INSTALL_GIT_EXAMPLE, key: 'installGitTemplateHint' as const },
    { example: INSTALL_PATH_EXAMPLE, key: 'installPathTemplateHint' as const },
  ])('asks for a real value when the field holds $example, including after a language change', async ({ example, key }) => {
    const install = { ...IDLE_INSTALL, open: true, spec: example }
    const { set, setLanguage } = renderTab({ install })
    const hint = screen.getByRole('status')
    expect(hint.textContent).toBe(en[key])
    expect(screen.getByRole('textbox', { name: en.installSpecLabel }).getAttribute('aria-describedby')).toBe(hint.id)
    await setLanguage(zh)
    expect(screen.getByRole('status').textContent).toBe(zh[key])
    expect(screen.getByRole('note').textContent).toContain(zh.installGuideSafety)
    await set({ install: { ...install, spec: '@actual/plugin' } })
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByRole('textbox', { name: zh.installSpecLabel }).getAttribute('aria-describedby')).toBeNull()
  })

  it('opens a guide under the field and drops an example into it', async () => {
    const { actions } = renderTab({ install: { ...IDLE_INSTALL, open: true } })
    expect(screen.queryByText(en.installGuideIdHint)).toBeNull()
    const toggle = screen.getByRole('button', { name: en.installGuideToggle })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    await fireEvent.click(toggle)
    expect(screen.getByRole('button', { name: en.installGuideHide }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText(en.installGuideIdHint)).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    await fireEvent.click(screen.getByRole('button', { name: en.installGuideFillAria.replace('{example}', en.installGuideIdExample) }))
    expect(actions.editInstallSpec).toHaveBeenCalledExactlyOnceWith(en.installGuideIdExample)
    await fireEvent.click(screen.getByRole('button', { name: en.installGuideHide }))
    expect(screen.queryByText(en.installGuideIdHint)).toBeNull()
  })

  it('opens a bundle\'s page with its facts and rows, and uninstalls from it', async () => {
    const { actions, set } = renderTab({
      packages: [pkg({
        meta: { description: { en: 'A sidebar.' } },
        rows: [row(), row({ rowId: 'theme', moduleName: 'dsh-better-sidebar/theme', entryId: 'include:theme' as PluginEntryId, enabled: false, phase: null })],
      })],
    })
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
    const detail = document.querySelector('[data-plugin-detail="dsh-better-sidebar"]') as HTMLElement
    expect(within(detail).getByRole('heading', { level: 3 }).textContent).toBe('dsh-better-sidebar')
    // The version sits beside the name as a tag.
    expect(within(detail).getByText('v0.16.0')).toBeTruthy()
    expect(document.querySelector('[data-plugin-name]')?.textContent).toBe('dsh-better-sidebar')
    expect(within(detail).getByText('A sidebar.')).toBeTruthy()
    // The rows, in order, with their state and their module.
    const rows = within(detail).getAllByRole('listitem').filter(item => item.hasAttribute('data-plugin-row'))
    expect(rows.map(item => item.getAttribute('data-plugin-row'))).toEqual(['include:sidebar', 'include:theme'])
    expect(rows[1]?.getAttribute('data-state')).toBe('off')
    expect(within(detail).getByText(en.partsCountTotal.replace('{count}', '2'), { exact: false })).toBeTruthy()
    expect(within(detail).getByRole('switch', { name: en.partToggle.replace('{name}', 'dsh-better-sidebar/theme') })).toBeTruthy()
    expect(within(detail).getByText(en.rowPhaseActive)).toBeTruthy()
    expect(within(detail).getByText(en.partOff)).toBeTruthy()
    await fireEvent.click(await uninstallMenu(detail, en))
    expect(actions.uninstall).toHaveBeenCalledWith('dsh-better-sidebar')
    await fireEvent.click(within(detail).getByRole('switch', { name: en.enableToggle.replace('{name}', 'dsh-better-sidebar') }))
    expect(actions.setEnabled).toHaveBeenCalledWith('dsh-better-sidebar', false)
    // A bundle without rows says so.
    await set({ packages: [pkg()] })
    expect(within(detail).getByText(en.partsEmpty)).toBeTruthy()
    // A problem and a protection the Host reports read on the page in the dictionary's words.
    await set({ packages: [pkg({ error: { code: 'operation-error', diagnostic: 'unreadable' }, readOnlyReason: 'management-required' })] })
    expect(within(detail).getByText('unreadable')).toBeTruthy()
    expect(within(detail).queryByText(en.reasonManagementRequired)).toBeNull()
    expect(within(detail).queryByRole('button', { name: en.moreAction })).toBeNull()
    await set({ packages: [pkg({ error: { code: 'not-bundle' } })] })
    expect(within(detail).getByText(en.packageErrorBundle)).toBeTruthy()
    // The Host skipped this selected bundle's layer without reading its patch: it is not running, and its rows are unknown.
    expect(within(detail).getByText(en.statusNotRunning)).toBeTruthy()
    expect(within(detail).queryByText(en.statusProblem)).toBeNull()
    expect(detail.querySelector('[data-plugin-rows]')).toBeNull()
    await set({ packages: [pkg({ error: { code: 'operation-error' } })] })
    expect(within(detail).getByText(en.reasonOperationError)).toBeTruthy()
    // An incompatibility reads from its structured packages in the dictionary's words, one sentence per package.
    await set({ packages: [pkg({ error: { code: 'incompatible-version', incompatible: [INCOMPATIBLE, { ...INCOMPATIBLE, name: 'other' }] } })] })
    expect(within(detail).getByText(`${incompatibleText()} ${incompatibleText('other')} ${en.reasonIncompatibleInstalled}`)).toBeTruthy()
    await set({ packages: [pkg({ error: { code: 'incompatible-version' } })] })
    expect(within(detail).getByText(`${en.reasonIncompatibleVersionUnnamed} ${en.reasonIncompatibleInstalled}`)).toBeTruthy()
    await set({ packages: [pkg({ enabled: false, error: { code: 'unsupported-platform' } })] })
    expect(within(detail).getByText(en.reasonUnsupportedPlatform, { selector: 'p' })).toBeTruthy()
    expect(within(detail).queryByRole('switch', { name: en.enableToggle.replace('{name}', 'dsh-better-sidebar') })).toBeNull()
    await set({ packages: [pkg({ enabled: true, error: { code: 'unsupported-platform', platforms: ['darwin', 'win32'] } })] })
    expect(within(detail).getByText('This plugin does not support this operating system; it only supports macOS and Windows.')).toBeTruthy()
    expect(within(detail).getByRole('switch', { name: en.enableToggle.replace('{name}', 'dsh-better-sidebar') })).toHaveProperty('disabled', false)
    await set({ packages: [pkg({ enabled: false, error: { code: 'unsupported-platform', platforms: ['freebsd'] } })] })
    expect(within(detail).getByText('This plugin does not support this operating system; it only supports freebsd.')).toBeTruthy()
    await set({ notice: { kind: 'failed', action: 'enable', error: { code: 'unsupported-platform', platforms: ['darwin', 'win32'] }, reason: '', packageName: 'dsh-better-sidebar', seq: 1 } })
    expect(screen.getByRole('alert').textContent).toBe(en.failedEnable + ': This plugin only supports macOS and Windows.')
    expect(within(screen.getByRole('alert')).queryByRole('button')).toBeNull()
    await set({ notice: null, install: { ...IDLE_INSTALL, open: true, spec: 'dsh-cua', phase: 'failed', failure: { error: { code: 'unsupported-platform', platforms: ['darwin', 'win32'] }, reason: '' } } })
    expect(screen.getByText('This plugin does not support this operating system; it only supports macOS and Windows.')).toBeTruthy()
    await set({ install: IDLE_INSTALL })
    // A bundle that leaves the list drops back cleanly.
    const { version: _version, ...unversioned } = pkg()
    await set({ packages: [unversioned] })
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
    expect(screen.queryByText('No description.')).toBeNull()
    expect(screen.queryByText(en.versionTag.replace('{version}', '0.16.0'))).toBeNull()
    await set({ packages: [] })
    expect(document.querySelector('[data-plugin-detail]')).toBeNull()
    expect(screen.getByText(en.empty)).toBeTruthy()
  })

  it('switches the rows of a bundle that is on, filters a long list, and locks what the Host will not address', async () => {
    const rows = Array.from({ length: 12 }, (_row, index): PackageRow => {
      const live = row({
        rowId: `row-${String(index)}`, entryId: `include:row-${String(index)}` as PluginEntryId,
        ...index === 1 ? { readOnlyReason: 'unaddressable' as const } : {},
        ...index === 3 ? { phase: 'failed' as const } : {},
        ...index === 4 ? { phase: 'loading' as const } : {},
        ...index === 5 ? { phase: 'unloading' as const } : {},
      })
      if (index !== 2) return live
      // The third row has no live entry: nothing to switch.
      const { entryId: _entryId, ...unmounted } = live
      return { ...unmounted, enabled: false, phase: null }
    })
    const { actions, set } = renderTab({ packages: [pkg({ rows })], busy: [rowKey('include:row-5')] })
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
    const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
    const toggle = (id: string): HTMLElement => within(detail.querySelector<HTMLElement>(`[data-plugin-row="${id}"]`)!)
      .getByRole('switch', { name: en.partToggle.replace('{name}', 'dsh-better-sidebar') })
    expect(within(detail).getByText(en.partsCountTotal.replace('{count}', '12'), { exact: true })).toBeTruthy()
    expect(within(detail).queryByText(en.partsCountRunning.replace('{count}', '8'))).toBeNull()
    expect(within(detail).queryByText(en.partsCountOff.replace('{count}', '1'))).toBeNull()
    expect(within(detail).queryByText(en.partsCountFailed.replace('{count}', '1'))).toBeNull()
    await fireEvent.click(toggle('include:row-0'))
    expect(actions.setRowEnabled).toHaveBeenCalledWith('include:row-0', false)
    // A protected row, a row without a live entry, and a row with a write in flight cannot be switched.
    const locked = toggle('include:row-1')
    expect(locked).toHaveProperty('disabled', true)
    expect(locked.getAttribute('title')).toBe(en.reasonUnaddressable)
    expect(toggle('row-2')).toHaveProperty('disabled', true)
    await fireEvent.click(toggle('row-2'))
    expect(actions.setRowEnabled).toHaveBeenCalledTimes(1)
    expect(toggle('include:row-5')).toHaveProperty('disabled', true)
    expect(within(detail.querySelector<HTMLElement>('[data-plugin-row="include:row-3"]')!).getByText(en.rowPhaseFailed)).toBeTruthy()
    expect(within(detail).getByText(en.rowPhaseLoading)).toBeTruthy()
    expect(within(detail).getByText(en.rowPhaseUnloading)).toBeTruthy()
    expect(document.querySelector('[data-plugin-row="include:row-3"]')?.getAttribute('data-state')).toBe('failed')
    expect(document.querySelector('[data-plugin-row="include:row-4"] [data-state="ongoing"]')).not.toBeNull()
    expect(document.querySelector('[data-plugin-row="include:row-5"] [data-state="ongoing"]')).not.toBeNull()
    // A long list gets a filter; nothing matching says so.
    const filter = within(detail).getByRole('searchbox', { name: en.partsFilter })
    await fireEvent.change(filter, { target: { value: 'ROW-1' } })
    expect(within(detail).getAllByRole('listitem').filter(item => item.hasAttribute('data-plugin-row'))).toHaveLength(3)
    await fireEvent.change(filter, { target: { value: 'nothing' } })
    expect(within(detail).getByText(en.partsFilterEmpty)).toBeTruthy()
    await fireEvent.change(filter, { target: { value: '' } })
    // A bundle that is off shows its rows without switches.
    await set({ packages: [pkg({ enabled: false, rows: rows.slice(0, 2).map(item => ({ ...item, enabled: false, phase: null })) })] })
    expect(within(detail).queryByRole('switch', { name: en.partToggle.replace('{name}', 'dsh-better-sidebar') })).toBeNull()
    expect(within(detail).getAllByText(en.partOff)).toHaveLength(2)
    // A row without a fiber, on a bundle that is on, reads idle.
    await set({ packages: [pkg({ rows: [row({ phase: null })] })] })
    expect(within(detail).getByText(en.rowStateIdle)).toBeTruthy()
  })

  describe.each(['package', 'custom registry'] as const)('%s input IME confirmation', async (input) => {
    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { cleanup(); vi.useRealTimers() })
    const inputName = input === 'package' ? en.installSpecLabel : en.registryCustom
    const open: InstallState = {
      ...IDLE_INSTALL, open: true, spec: 'dsh-new', registryOpen: true,
      registry: { kind: 'custom', url: 'https://npm.corp.example/' },
    }
    const enter = async (field: HTMLElement) => {
      // oxlint-disable-next-line typescript/no-deprecated -- Exercise native Enter's legacy keyCode in the IME regression.
      const event = new KeyboardEvent('keydown', { key: 'Enter', isComposing: false, keyCode: 13, bubbles: true, cancelable: true })
      await fireEvent(field, event)
      expect(event.defaultPrevented).toBe(false)
    }

    it('guards active composition and the first 10ms after compositionend without native flags', async () => {
      const { actions } = renderTab({ install: open })
      const field = screen.getByRole('textbox', { name: inputName })
      await fireEvent.compositionStart(field)
      enter(field)
      expect(actions.runInstall).not.toHaveBeenCalled()
      await fireEvent.compositionEnd(field)
      enter(field)
      await act(() => { vi.advanceTimersByTime(9) })
      enter(field)
      expect(actions.runInstall).not.toHaveBeenCalled()
      await act(() => { vi.advanceTimersByTime(1) })
      enter(field)
      expect(actions.runInstall).toHaveBeenCalledOnce()
    })

    it('keeps composition state independent from the other input', async () => {
      const { actions } = renderTab({ install: open })
      const field = screen.getByRole('textbox', { name: inputName })
      const other = screen.getByRole('textbox', { name: input === 'package' ? en.registryCustom : en.installSpecLabel })
      await fireEvent.compositionStart(field)
      enter(other)
      expect(actions.runInstall).toHaveBeenCalledOnce()
      enter(field)
      expect(actions.runInstall).toHaveBeenCalledOnce()
    })

    it.each(['active', 'ended'] as const)('clears %s composition on blur and dialog reopen', async (phase) => {
      const { actions, set } = renderTab({ install: open })
      const field = screen.getByRole('textbox', { name: inputName })
      await fireEvent.compositionStart(field)
      if (phase === 'ended') await fireEvent.compositionEnd(field)
      await fireEvent.blur(field)
      enter(field)
      expect(actions.runInstall).toHaveBeenCalledOnce()
      await fireEvent.compositionStart(field)
      if (phase === 'ended') await fireEvent.compositionEnd(field)
      await set({ install: { ...open, open: false } })
      await set({ install: open })
      enter(screen.getByRole('textbox', { name: inputName }))
      expect(actions.runInstall).toHaveBeenCalledTimes(2)
    })

    if (input === 'custom registry') {
      it('clears composition when the registry menu closes and reopens', async () => {
        const { actions, set } = renderTab({ install: open })
        await fireEvent.compositionStart(screen.getByRole('textbox', { name: inputName }))
        await set({ install: { ...open, registryOpen: false } })
        await set({ install: open })
        enter(screen.getByRole('textbox', { name: inputName }))
        expect(actions.runInstall).toHaveBeenCalledOnce()
      })
    }

    it.each([
      { signal: 'isComposing', isComposing: true, keyCode: 13 },
      { signal: 'legacy keyCode 229', isComposing: false, keyCode: 229 },
    ])('leaves $signal Enter to the IME and installs on the next ordinary Enter', async ({ isComposing, keyCode }) => {
      const { actions } = renderTab({
        install: {
          ...IDLE_INSTALL, open: true, spec: 'dsh-new', registryOpen: input === 'custom registry',
          registry: { kind: 'custom', url: 'https://npm.corp.example/' },
        },
      })
      const field = screen.getByRole('textbox', { name: input === 'package' ? en.installSpecLabel : en.registryCustom })
      await fireEvent.compositionStart(field)
      if (!isComposing) await fireEvent.compositionEnd(field)
      // oxlint-disable-next-line typescript/no-deprecated -- Exercise the legacy IME signal when isComposing is false.
      const confirm = new KeyboardEvent('keydown', { key: 'Enter', isComposing, keyCode, bubbles: true, cancelable: true })
      await fireEvent(field, confirm)
      expect(actions.runInstall).not.toHaveBeenCalled()
      expect(confirm.defaultPrevented).toBe(false)
      if (isComposing) await fireEvent.compositionEnd(field)
      await act(() => { vi.advanceTimersByTime(10) })
      await fireEvent.keyDown(field, { key: 'Enter', isComposing: false, keyCode: 13 })
      expect(actions.runInstall).toHaveBeenCalledOnce()
    })
  })

  it('takes a spec, checks it, and words what the check refused', async () => {
    const { actions, set } = renderTab({ install: { ...IDLE_INSTALL, open: true } })
    expect(screen.getByText(en.installDescription)).toBeTruthy()
    const install = () => screen.getByRole('button', { name: en.installRun })
    expect(install()).toHaveProperty('disabled', true)
    const field = screen.getByRole('textbox', { name: en.installSpecLabel })
    await fireEvent.change(field, { target: { value: 'dsh-x' } })
    expect(actions.editInstallSpec).toHaveBeenCalledWith('dsh-x')
    expect(document.querySelector('[data-terminal]')).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()

    await set({ install: { ...IDLE_INSTALL, open: true, spec: ' dsh-x ' } })
    await fireEvent.keyDown(screen.getByRole('textbox', { name: en.installSpecLabel }), { key: 'Enter' })
    await fireEvent.click(install())
    expect(actions.runInstall).toHaveBeenCalledTimes(2)
    // The check keeps the field and the button inert.
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'checking' } })
    expect(screen.getByRole('textbox', { name: en.installSpecLabel })).toHaveProperty('disabled', true)
    const checking = screen.getByRole('button', { name: en.installChecking })
    expect(checking).toHaveProperty('disabled', true)
    expect(checking.querySelector('[data-state="ongoing"]')).not.toBeNull()
    await fireEvent.keyDown(screen.getByRole('textbox', { name: en.installSpecLabel }), { key: 'Enter' })
    expect(actions.runInstall).toHaveBeenCalledTimes(2)

    // Each refusal reads under the field.
    const problems: [string, string][] = [
      ['invalid-spec', en.installProblemInvalid.replace('{reason}', 'r')],
      ['already-installed', en.installProblemInstalled],
      ['shipped', en.installProblemShipped],
      ['not-found', en.installProblemNotFound],
      ['not-a-package', en.installProblemNotPackage],
      ['not-a-bundle', en.installProblemNotBundle.replace('{reason}', 'r')],
      ['network', en.installProblemNetwork],
      ['unknown', en.installProblemUnknown.replace('{reason}', 'r')],
    ]
    for (const [problem, sentence] of problems) {
      await set({ install: { ...IDLE_INSTALL, open: true, spec: 'dsh-x', inputError: { problem: problem as never, reason: 'r' } } })
      expect(screen.getByRole('alert').textContent).toBe(sentence)
      expect(screen.getByRole('textbox', { name: en.installSpecLabel }).getAttribute('aria-invalid')).toBe('true')
    }
    // A check no registry answered names them all.
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'dsh-x', inputError: { problem: 'network', reason: 'r', registries: [null, MIRROR] } } })
    expect(screen.getByRole('alert').textContent).toBe(en.installProblemNetworkAll.replace('{registries}', `${en.registryDefault}, ${en.registryNpmmirror}`))
    await fireEvent.click(screen.getByRole('button', { name: en.close }))
    expect(actions.closeInstall).toHaveBeenCalledTimes(1)
  })

  it('shows the subject while installing, folds the pnpm output behind the details, and stops through the Host', async () => {
    const subject = { spec: 'dsh-x', status: 'accepted', kind: 'registry', name: 'dsh-x', version: '1.4.2', description: 'A sidebar.', bundle: true, registry: null } as const
    const run = { jobId: 'j1', command: 'pnpm add dsh-x', cwd: '/home/u/.dsh/profiles/web', output: 'Progress: resolved \x1b[96m1\x1b[39m\n' }
    const { actions, set } = renderTab({ install: { ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'running', subject, runs: [run] } })
    expect(screen.getByRole('status').textContent).toBe(en.installingTitle)
    expect(screen.getByRole('status').parentElement?.querySelector('[data-state="ongoing"]')).not.toBeNull()
    expect(screen.getByText('dsh-x')).toBeTruthy()
    expect(screen.getByText('A sidebar.')).toBeTruthy()
    expect(screen.getByText(en.installVersion.replace('{version}', '1.4.2'))).toBeTruthy()
    expect(screen.queryByRole('textbox')).toBeNull()
    // The output stays folded until asked for.
    expect(document.querySelector('[data-terminal]')).toBeNull()
    const details = screen.getByRole('button', { name: en.installDetailsShow })
    expect(details.getAttribute('aria-expanded')).toBe('false')
    await fireEvent.click(details)
    expect(actions.toggleInstallDetails).toHaveBeenCalledTimes(1)
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'running', subject, runs: [run], detailsOpen: true } })
    expect(screen.getByRole('button', { name: en.installDetailsHide }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText(en.installLocation.replace('{dir}', '/home/u/.dsh/profiles/web'))).toBeTruthy()
    // The run streams as a terminal: its command line, its coloured output so far, the running label.
    expect(screen.getByText('pnpm add dsh-x')).toBeTruthy()
    const terminal = document.querySelector('[data-terminal]') as HTMLElement
    expect(terminal.hasAttribute('data-running')).toBe(true)
    expect(within(terminal).getByText('1').getAttribute('style')).toContain('--dsw-static-blue-500')
    expect(within(terminal).getByText(en.terminalRunning)).toBeTruthy()
    // A long log folds its middle behind an expand control, so the dialog keeps its height while pnpm talks.
    const lines = Array.from({ length: 15 }, (_line, index) => `line ${String(index + 1)}`).join('\n')
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'running', subject, detailsOpen: true, runs: [{ ...run, output: `${lines}\n` }] } })
    expect(screen.queryByText('line 8')).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: en.terminalExpandAria.replace('{n}', '3') }))
    expect(screen.getByText('line 8')).toBeTruthy()
    // Before the first chunk there is no location to name, and a running install claims no output yet.
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'running', subject, detailsOpen: true } })
    expect(screen.queryByText(en.installDetailsNoOutput)).toBeNull()
    // Cancel and the back control each ask the Host to stop the run; the close control asks too, and closes once the Host confirms.
    await fireEvent.click(screen.getByRole('button', { name: en.installCancel }))
    await fireEvent.click(screen.getByRole('button', { name: en.installCancelAndEdit }))
    expect(actions.cancelInstall).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('button', { name: en.close })).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: en.installCloseCancels }))
    expect(actions.closeInstall).toHaveBeenCalledOnce()
  })

  it('waits with the Host through starting, stopping, and applying, and words an unconfirmed stop', async () => {
    const subject = { spec: 'slow', status: 'accepted', kind: 'registry', name: 'slow', bundle: true, registry: null } as const
    const { actions, set } = renderTab({ install: { ...IDLE_INSTALL, open: true, spec: 'slow', phase: 'starting', subject } })
    expect(screen.getByRole('status').textContent).toBe(en.installStarting)
    expect(screen.getByRole('button', { name: en.installCancel })).toHaveProperty('disabled', false)
    expect(screen.getByRole('button', { name: en.installCancelAndEdit })).toHaveProperty('disabled', false)
    await fireEvent.click(screen.getByRole('button', { name: en.installCloseCancels }))
    expect(actions.closeInstall).toHaveBeenCalledOnce()
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'slow', phase: 'running', subject } })
    await fireEvent.click(screen.getByRole('button', { name: en.installCancel }))
    await fireEvent.click(screen.getByRole('button', { name: en.installCancelAndEdit }))
    expect(actions.cancelInstall).toHaveBeenCalledTimes(2)
    // While the Host stops the run the terminal reads as cancelled rather than failed.
    await set({
      install: {
        ...IDLE_INSTALL, open: true, spec: 'slow', phase: 'cancelling', subject, detailsOpen: true,
        runs: [{ jobId: 'j', command: 'pnpm add slow', cwd: '/p', output: '', exitCode: null }],
      },
    })
    expect(screen.getByRole('status').textContent).toBe(en.installCancelling)
    expect(screen.getByRole('button', { name: en.installCancelling })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: en.close })).toHaveProperty('disabled', false)
    expect(within(document.querySelector('[data-terminal]') as HTMLElement).getByText(en.installCancelledShort)).toBeTruthy()
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'slow', phase: 'applying', subject } })
    expect(screen.getByRole('status').textContent).toBe(en.installApplying)
    expect(screen.getByRole('button', { name: en.installCancel })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: en.close })).toHaveProperty('disabled', false)
    // A stop the Host could not confirm says so over the running screen.
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'slow', phase: 'running', subject, failure: { reason: 'offline', uncertainty: 'cancellation' } } })
    expect(screen.getByRole('alert').textContent).toContain('offline')
    expect(screen.getByRole('button', { name: en.installCancel })).toHaveProperty('disabled', false)
  })

  it('offers to enable what a finished install added, and says when it waits for a restart', async () => {
    const subject = { spec: '/plugins/dsh-x', status: 'accepted', kind: 'path', name: 'dsh-x', bundle: true, registry: null } as const
    const { actions, set } = renderTab({
      install: {
        ...IDLE_INSTALL,
        open: true,
        spec: '/plugins/dsh-x',
        phase: 'done',
        subject,
        runs: [{ jobId: 'j1', command: 'pnpm add /plugins/dsh-x', cwd: '/p', output: 'Done in 1s\n', exitCode: 0 }],
        installed: 'dsh-x',
      },
    })
    expect(screen.getByText(en.installedTitle)).toBeTruthy()
    expect(screen.getByText(en.installedTitle).parentElement?.querySelector('[data-state="done"]')).not.toBeNull()
    // A path without a description reads by its kind.
    expect(screen.getByText('dsh-x')).toBeTruthy()
    expect(screen.getByText(en.installSubjectPath)).toBeTruthy()
    expect(screen.queryByText(en.installDoneRestart)).toBeNull()
    // No way back to the spec from here; enabling is the one action.
    expect(screen.queryByRole('button', { name: en.installEditAria })).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: en.installEnableNow }))
    expect(actions.enableInstalled).toHaveBeenCalledTimes(1)
    await set({ install: { ...IDLE_INSTALL, open: true, spec: '/plugins/dsh-x', phase: 'done', subject, installed: 'dsh-x', restartRequired: true, restartReason: 'host-module', enabling: true } })
    expect(screen.getByRole('button', { name: en.installEnableNow })).toHaveProperty('disabled', true)
    expect(screen.getByText(en.installDoneRestart.replace('{reason}', en.restartReasonHostModule))).toBeTruthy()

    // A run that named no bundle leaves only Done.
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'done', subject: { spec: 'dsh-x', status: 'accepted', kind: 'registry', name: 'dsh-x', bundle: true, registry: null } } })
    expect(screen.getByText(en.installDoneNothing)).toBeTruthy()
    expect(screen.queryByRole('button', { name: en.installEnableNow })).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: en.installClose }))
    expect(actions.closeInstall).toHaveBeenCalledTimes(1)
  })

  it.each([
    '@deepseek-ai/dsh-subagent-codex',
    '@deepseek-ai/dsh-subagent-claude-code',
  ])('offers explicit enablement after installing a disabled catalog bundle: %s', async (name) => {
    const spec = `link:/plugins/${name.split('/').at(-1)}`
    const { actions } = renderTab({ install: {
      ...IDLE_INSTALL, open: true, spec, phase: 'done', installed: name, installedVersion: '0.2.3-alpha.2',
      subject: { status: 'accepted', spec, name, kind: 'path', registry: null, bundle: true, selection: false },
    } })
    expect(actions.enableInstalled).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: en.installClose })).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: en.installEnableNow }))
    expect(actions.enableInstalled).toHaveBeenCalledExactlyOnceWith()
  })

  it('closes a completed catalog installation that already selected enablement', async () => {
    const name = '@acme/catalog-bundle'
    const { actions } = renderTab({ install: {
      ...IDLE_INSTALL, open: true, spec: name, phase: 'done', installed: name,
      subject: { status: 'accepted', spec: name, name, kind: 'registry', registry: null, bundle: true, selection: true },
    } })
    expect(screen.queryByRole('button', { name: en.installEnableNow })).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: en.installClose }))
    expect(actions.closeInstall).toHaveBeenCalledTimes(1)
    expect(actions.enableInstalled).not.toHaveBeenCalled()
  })

  it.each([en, zh])('offers an existing bundled plugin without claiming a download or installation', async (dict) => {
    const name = '@acme/shipped-exploration'
    const { actions, setLanguage } = renderTab({ install: {
      ...IDLE_INSTALL, open: true, spec: name, phase: 'done', installed: name, installedVersion: '1.0.0',
      subject: { status: 'accepted', spec: name, name, kind: 'registry', registry: null, bundle: true, bundled: true, version: '1.0.0' },
    } })
    await setLanguage(dict)
    expect(screen.getByText(dict.installBundledTitle)).toBeTruthy()
    expect(screen.getByText(dict.installBundledDescription)).toBeTruthy()
    expect(screen.queryByText(dict.installedTitle)).toBeNull()
    expect(screen.queryByRole('button', { name: dict.installDetailsShow })).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: dict.installEnableNow }))
    expect(actions.enableInstalled).toHaveBeenCalledExactlyOnceWith()
  })

  it('asks to allow the scripts a blocked install left pending, retries with them, and says what was allowed', async () => {
    const subject = { spec: 'dsh-x', status: 'accepted', kind: 'registry', name: 'dsh-x', bundle: true, registry: null } as const
    const { actions, set } = renderTab({
      install: {
        ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'failed', subject,
        failure: { reason: 'ERR', kind: 'build-blocked', pendingBuilds: ['native', '@scope/other'] },
      },
    })
    expect(screen.getByText(en.installFailureBuildBlocked)).toBeTruthy()
    const group = screen.getByRole('group', { name: en.installApprovalTitle })
    expect(within(group).getByText('native')).toBeTruthy()
    expect(within(group).getByText('@scope/other')).toBeTruthy()
    expect(within(group).getByText(en.installApprovalCaution)).toBeTruthy()
    // Plain retry would fail the same way, so only the approval is offered.
    expect(screen.queryByRole('button', { name: en.installRetry })).toBeNull()
    await fireEvent.click(within(group).getByRole('button', { name: en.installApproveAndRetry }))
    expect(actions.approveBuildsAndRetry).toHaveBeenCalledTimes(1)
    // Without the pending names the failure reads as the manual instruction, and plain retry is back.
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'failed', subject, failure: { reason: 'ERR', kind: 'build-blocked' } } })
    expect(screen.getByText(en.installFailureBuildBlockedManual)).toBeTruthy()
    expect(screen.queryByRole('group', { name: en.installApprovalTitle })).toBeNull()
    expect(screen.getByRole('button', { name: en.installRetry })).toBeTruthy()
    // The installed screen says which scripts were allowed.
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'done', subject, installed: 'dsh-x', approvedBuilds: ['native'] } })
    expect(screen.getByText(en.installDoneApproved.replace('{names}', 'native'))).toBeTruthy()
  })

  it('names the exact spec when pnpm installed another version than the one inspected', async () => {
    const subject = { spec: 'dsh-x', status: 'accepted', kind: 'registry', name: 'dsh-x', version: '1.4.2', bundle: true, registry: null } as const
    const other = en.installDoneOtherVersion
      .replace('{installed}', '1.4.1').replaceAll('{version}', '1.4.2').replace('{exact}', 'dsh-x@1.4.2')
    const done = { ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'done', installed: 'dsh-x' } as const
    const { set } = renderTab({ install: { ...done, subject, installedVersion: '1.4.1' } })
    expect(screen.getByText(other)).toBeTruthy()
    // The subject card shows the version pnpm installed.
    expect(screen.getByText(en.installVersion.replace('{version}', '1.4.1'))).toBeTruthy()
    // A run that fell back to another registry may have received another release, so nothing is claimed.
    await set({ install: { ...done, subject, installedVersion: '1.4.1', attempts: { registries: [null, 'https://mirror.example/'], total: 2 } } })
    expect(screen.queryByText(other)).toBeNull()
    await set({ install: { ...done, subject, installedVersion: '1.4.1', attempts: { registries: [null], total: 2 } } })
    expect(screen.getByText(other)).toBeTruthy()
    const { name: _name, ...unnamed } = subject
    await set({ install: { ...done, subject: unnamed, installedVersion: '1.4.1' } })
    expect(screen.queryByText(other)).toBeNull()
    await set({ install: { ...done, subject, installedVersion: '1.4.2' } })
    expect(screen.queryByText(other)).toBeNull()
    await set({ install: { ...done, subject: { ...subject, kind: 'path' }, installedVersion: '1.4.1' } })
    expect(screen.queryByText(other)).toBeNull()
  })

  it('words a failed install by its kind, else in the Host\'s words, and retries it', async () => {
    const subject = { spec: 'github:a/b', status: 'accepted', kind: 'git', bundle: null, registry: null, host: 'github.com' } as const
    const { actions, set } = renderTab({
      install: {
        ...IDLE_INSTALL,
        open: true,
        spec: 'github:a/b',
        phase: 'failed',
        subject,
        detailsOpen: true,
        runs: [{ jobId: 'j1', command: 'pnpm add github:a/b', cwd: '/p', output: 'ERR\n', exitCode: 1 }],
        failure: { reason: 'ERR\n', kind: 'network', failedAt: 'spec-host' },
      },
    })
    expect(screen.getByRole('alert').textContent).toBe(en.installFailedTitle)
    // A git spec the Host could not reach reads by its own host: no registry stands in for it, so none is offered.
    expect(screen.getByText(en.installFailureNetworkHost.replace('{host}', 'github.com'))).toBeTruthy()
    expect(screen.queryByRole('button', { name: en.installChangeRegistry })).toBeNull()
    // A git spec without a manifest reads by its address and kind.
    expect(screen.getByText('github:a/b')).toBeTruthy()
    expect(screen.getByText(en.installSubjectGit)).toBeTruthy()
    expect(screen.getByText(en.terminalExitCode.replace('{code}', '1'))).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: en.installRetry }))
    expect(actions.runInstall).toHaveBeenCalledTimes(1)
    await fireEvent.click(screen.getByRole('button', { name: en.installEditAria }))
    expect(actions.cancelInstall).toHaveBeenCalledTimes(1)

    const kinds: [string, string][] = [
      ['pnpm-missing', en.installFailurePnpmMissing], ['timeout', en.installFailureTimeout],
      ['not-found', en.installFailureNotFound], ['no-matching-version', en.installFailureNoMatchingVersion],
      ['disk-full', en.installFailureDiskFull], ['permission', en.installFailurePermission],
      ['build-blocked', en.installFailureBuildBlockedManual], ['integrity', en.installFailureIntegrity], ['unknown', en.installFailureGeneric],
    ]
    for (const [kind, sentence] of kinds) {
      await set({ install: { ...IDLE_INSTALL, open: true, spec: 'x', phase: 'failed', failure: { reason: 'r', kind: kind as never } } })
      expect(screen.getByText(sentence)).toBeTruthy()
    }
    // A failure without a kind reads by its code, else in the Host's words; without words, or without a failure at all, generically.
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'x', phase: 'failed', failure: { reason: '', error: { code: 'not-bundle' } } } })
    expect(screen.getByText(en.reasonNotBundle)).toBeTruthy()
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'x', phase: 'failed', failure: { reason: 'ERR_PNPM_ADDING_TO_ROOT', error: { code: 'operation-error', diagnostic: 'ERR_PNPM_ADDING_TO_ROOT' } } } })
    expect(screen.getByText('ERR_PNPM_ADDING_TO_ROOT')).toBeTruthy()
    // A compatibility refusal outranks the kind pnpm's exit was classified as.
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'x', phase: 'failed',
      failure: { reason: '', error: { code: 'incompatible-version', incompatible: [INCOMPATIBLE] }, kind: 'unknown' } } })
    expect(screen.getByText(`${incompatibleText()} ${en.reasonIncompatibleInstall}`)).toBeTruthy()
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'x', phase: 'failed', failure: { reason: '', error: { code: 'incompatible-version' } } } })
    expect(screen.getByText(`${en.reasonIncompatibleVersionUnnamed} ${en.reasonIncompatibleInstall}`)).toBeTruthy()
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'x', phase: 'failed', failure: { reason: 'the transport said so' } } })
    expect(screen.getByText('the transport said so')).toBeTruthy()
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'x', phase: 'failed', failure: { reason: '' } } })
    expect(screen.getByText(en.installFailureGeneric)).toBeTruthy()
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'x', phase: 'failed', failure: null } })
    expect(screen.getByText(en.installFailureGeneric)).toBeTruthy()
    // A tarball spec reads by its kind too.
    await set({ install: { ...IDLE_INSTALL, open: true, spec: '/p/x.tgz', phase: 'failed', subject: { spec: '/p/x.tgz', status: 'accepted', kind: 'tarball', bundle: null, registry: null }, failure: null } })
    expect(screen.getByText(en.installSubjectTarball)).toBeTruthy()
  })

  it('names an enable-stage failure and points the details at the complete Host log', async () => {
    const subject = { spec: 'dsh-x', status: 'accepted', kind: 'registry', name: 'dsh-x', bundle: true, registry: null } as const
    const logPath = '/home/u/.dsh/profiles/web/plugin-manager/runs/install.log'
    const enabling: InstallState = {
      ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'failed', subject, detailsOpen: true, logPath,
      failure: { reason: 'activation refused', stage: 'enable', enabled: true },
    }
    const { set } = renderTab({ install: enabling })
    // The enabled bundle could not be applied, so the screen separates the finished install from the failure.
    expect(screen.getByText(en.installFailedEnabling)).toBeTruthy()
    // No terminal chunk reached the dialog; the details say what the dialog received, not what the run printed.
    expect(screen.getByText(en.installDetailsNoOutput)).toBeTruthy()
    // They still point at the Host's complete log for the run that settled the dialog.
    expect(screen.getByText(en.installLogPath.replace('{path}', logPath))).toBeTruthy()
    // A failure of the install itself names no finished install.
    await set({ install: { ...enabling, failure: { reason: 'activation refused', stage: 'install', enabled: true } } })
    expect(screen.queryByText(en.installFailedEnabling)).toBeNull()
    // An install that never asked to enable the bundle cannot have failed enabling it.
    await set({ install: { ...enabling, failure: { reason: 'activation refused', stage: 'enable', enabled: false } } })
    expect(screen.queryByText(en.installFailedEnabling)).toBeNull()
    // Without a reason the sentence is the only line: it names the step instead of the install command it finished.
    await set({ install: { ...enabling, failure: { reason: '', stage: 'enable', enabled: true } } })
    expect(screen.getAllByText(en.installFailedEnabling)).toHaveLength(1)
    expect(screen.queryByText(en.installFailureGeneric)).toBeNull()
    // Without a settled run's log the details offer no path.
    await set({ install: { ...enabling, logPath: null } })
    expect(screen.queryByText(en.installLogPath.replace('{path}', logPath))).toBeNull()
  })

  it.each(['network', 'timeout'] as const)('shows GitHub recovery only after a %s failure and returns to package input', async (kind) => {
    const subject = { spec: 'github:a/b', status: 'accepted', kind: 'git', bundle: null, registry: null, host: 'github.com' } as const
    const failed: InstallState = {
      ...IDLE_INSTALL, open: true, spec: subject.spec, registries: REGISTRIES, phase: 'failed', subject,
      failure: { reason: 'GitHub connection failed', kind, failedAt: 'spec-host' },
    }
    const { actions, set, setLanguage } = renderTab({ install: { ...failed, phase: 'idle', failure: null } })
    expect(screen.queryByText(en.installGithubFailedTitle)).toBeNull()
    await set({ install: failed })
    const dialog = screen.getByRole('dialog', { name: kind === 'timeout' ? en.installGithubTimeoutTitle : en.installGithubFailedTitle })
    expect(within(dialog).getByText(en.installGithubFailedDescription)).toBeTruthy()
    expect(screen.queryByRole('button', { name: en.installRetry })).toBeNull()
    await fireEvent.click(within(dialog).getByRole('button', { name: en.installUseGithubMirror }))
    expect(actions.useGithubMirror).toHaveBeenCalledOnce()
    expect(actions.runInstall).not.toHaveBeenCalled()
    await fireEvent.click(within(dialog).getByRole('button', { name: en.cancel }))
    expect(actions.closeInstall).toHaveBeenCalledOnce()
    await setLanguage(zh)
    expect(screen.getByRole('dialog', { name: kind === 'timeout' ? '连接 GitHub 超时' : '无法访问 GitHub' })).toBeTruthy()
    expect(screen.getByText('请尝试其他安装来源。')).toBeTruthy()
    await set({ install: { ...IDLE_INSTALL, open: true, mirrorRecovery: true, registries: REGISTRIES, registry: { kind: 'offered', registry: MIRROR } } })
    const form = within(screen.getByRole('dialog', { name: zh.installTitle }))
    expect(form.queryByText(zh.installDescription)).toBeNull()
    expect(form.queryByRole('textbox', { name: zh.installSpecLabel })).toBeNull()
    const input = screen.getByRole('textbox', { name: zh.installPackageLabel })
    expect(input).toHaveProperty('value', '')
    expect(document.activeElement).toBe(input)
    expect(screen.getByRole('button', { name: zh.installRun })).toHaveProperty('disabled', true)
    expect(form.getAllByRole('button')).toEqual([
      form.getByRole('button', { name: zh.close }),
      form.getByRole('button', { name: zh.installGuideToggle }),
      form.getByRole('button', { name: '安装源 中国大陆镜像源' }),
      form.getByRole('button', { name: zh.installRun }),
    ])
  })

  it('offers another way instead of a mirror the failed GitHub install already asked', async () => {
    const subject = { spec: 'github:a/b', status: 'accepted', kind: 'git', bundle: null, registry: null, host: 'github.com' } as const
    const failed: InstallState = {
      ...IDLE_INSTALL, open: true, spec: subject.spec, registries: REGISTRIES, registry: { kind: 'offered', registry: MIRROR },
      phase: 'failed', subject, failure: { reason: 'GitHub connection timed out', kind: 'timeout', failedAt: 'spec-host' },
    }
    const { actions, set, setLanguage } = renderTab({ install: failed })
    // The mirror picked from the options, also while pnpm's own configuration is unread, typed as an address, or named
    // by pnpm's own configuration.
    for (const patch of [
      {},
      { registries: { ...REGISTRIES, resolved: null } },
      { registry: { kind: 'custom', url: ' https://registry.npmmirror.com ' } },
      { registries: { ...REGISTRIES, resolved: MIRROR }, registry: { kind: 'offered', registry: null } },
    ] as const) {
      await set({ install: { ...failed, ...patch } })
      const dialog = within(screen.getByRole('dialog', { name: en.installGithubTimeoutTitle }))
      expect(dialog.getByText(en.installGithubFailedDescription)).toBeTruthy()
      expect(dialog.getAllByRole('button')).toEqual([
        dialog.getByRole('button', { name: en.close }),
        dialog.getByRole('button', { name: en.cancel }),
        dialog.getByRole('button', { name: en.installTryAnotherWay }),
      ])
    }
    await fireEvent.click(screen.getByRole('button', { name: en.installTryAnotherWay }))
    expect(actions.useGithubMirror).toHaveBeenCalledOnce()
    expect(actions.runInstall).not.toHaveBeenCalled()
    // The form it returns to opens the guide to the package-name example.
    await set({ install: { ...IDLE_INSTALL, open: true, mirrorRecovery: true, registries: REGISTRIES, registry: failed.registry } })
    expect(screen.getByRole('button', { name: en.installGuideHide }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText(en.installGuideIdHint)).toBeTruthy()
    // A typed address other than the mirror can still switch to it.
    await set({ install: { ...failed, registry: { kind: 'custom', url: 'npm.corp' } } })
    expect(screen.getByRole('button', { name: en.installUseGithubMirror })).toBeTruthy()
    await setLanguage(zh)
    await set({ install: failed })
    expect(screen.getByRole('button', { name: '试试其他方式' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '改用国内镜像' })).toBeNull()
  })

  it('keeps the ordinary failure view for registry errors, other hosts, and unavailable mirrors', async () => {
    const failed: InstallState = {
      ...IDLE_INSTALL, open: true, registries: REGISTRIES, phase: 'failed',
      subject: { spec: 'github:a/b', status: 'accepted', kind: 'git', bundle: null, registry: null, host: 'github.com' },
      failure: { reason: 'failed', kind: 'network', failedAt: 'registry' },
    }
    const { set } = renderTab({ install: failed })
    expect(screen.getByRole('button', { name: en.installChangeRegistry })).toBeTruthy()
    for (const patch of [
      { subject: { ...failed.subject!, host: 'gitlab.com' } },
      { subject: null },
      { registries: { ...REGISTRIES, fallbackRegistries: [] } },
      { registries: null },
      { failure: { reason: 'not found', kind: 'not-found' as const, failedAt: 'spec-host' as const } },
    ]) {
      await set({ install: { ...failed, failure: { reason: 'failed', kind: 'network', failedAt: 'spec-host' }, ...patch } })
      expect(screen.queryByRole('dialog', { name: en.installGithubFailedTitle })).toBeNull()
      expect(screen.getByRole('button', { name: en.installRetry })).toBeTruthy()
    }
  })

  it('selects the custom registry from its whole area and focuses the address without clearing it', async () => {
    const open = { ...IDLE_INSTALL, open: true, registryOpen: true, registries: REGISTRIES }
    const { actions, set } = renderTab({ install: open })
    const field = screen.getByRole('textbox', { name: en.registryCustom })
    const label = screen.getByRole('radio', { name: en.registryCustom }).parentElement!
    const area = label.parentElement!
    expect(field).toHaveProperty('disabled', false)
    for (const target of [area, label, screen.getByText(en.registryCustomHint)]) {
      field.blur()
      await set({ install: open })
      actions.chooseRegistry.mockClear()
      await fireEvent.pointerDown(target)
      await fireEvent.click(target)
      expect(actions.chooseRegistry).toHaveBeenCalledExactlyOnceWith({ kind: 'custom', url: '' })
      expect(document.activeElement).toBe(field)
    }
    await set({ install: { ...open, registry: { kind: 'custom', url: 'https://npm.corp/' } } })
    field.blur()
    actions.chooseRegistry.mockClear()
    field.focus()
    await fireEvent.click(field)
    await fireEvent.click(area)
    expect(document.activeElement).toBe(field)
    expect(field).toHaveProperty('value', 'https://npm.corp/')
    expect(actions.chooseRegistry).not.toHaveBeenCalled()
    field.blur()
    await fireEvent.click(screen.getByRole('radio', { name: OFFICIAL_OPTION }))
    await set({ install: open })
    expect(field).toHaveProperty('value', 'https://npm.corp/')
    await fireEvent.click(screen.getByRole('radio', { name: MIRROR_OPTION }))
    await set({ install: { ...open, registry: { kind: 'offered', registry: MIRROR } } })
    await fireEvent.click(area)
    expect(actions.chooseRegistry).toHaveBeenLastCalledWith({ kind: 'custom', url: 'https://npm.corp/' })
    expect(document.activeElement).toBe(field)
  })

  it('keeps the selected registry on keyboard focus and selects custom through its radio', async () => {
    const open = { ...IDLE_INSTALL, open: true, registryOpen: true, registries: REGISTRIES }
    const { actions } = renderTab({ install: open })
    const field = screen.getByRole('textbox', { name: en.registryCustom })
    const official = screen.getByRole('radio', { name: OFFICIAL_OPTION })
    await act(() => { official.focus() })
    await fireEvent.keyDown(official, { key: 'Tab' })
    expect(document.activeElement).toBe(field)
    expect(official).toHaveProperty('checked', true)
    expect(actions.chooseRegistry).not.toHaveBeenCalled()
    await fireEvent.keyDown(field, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(official)
    await fireEvent.keyDown(official, { key: 'Tab', shiftKey: true })
    const toggle = screen.getByRole('button', { name: `${en.registryToggle} ${en.registryOfficial}` })
    expect(document.activeElement).toBe(toggle)
    expect(actions.toggleRegistryOptions).toHaveBeenCalledOnce()
    actions.toggleRegistryOptions.mockClear()
    field.focus()
    await fireEvent.keyDown(field, { key: 'Tab' })
    expect(document.activeElement).toBe(toggle)
    expect(actions.toggleRegistryOptions).toHaveBeenCalledOnce()
    const custom = screen.getByRole('radio', { name: en.registryCustom })
    custom.focus()
    await fireEvent.keyDown(custom, { key: ' ' })
    await fireEvent.click(custom)
    expect(actions.chooseRegistry).toHaveBeenCalledExactlyOnceWith({ kind: 'custom', url: '' })
    expect(document.activeElement).toBe(field)
  })

  it('focuses an invalid custom address when submission opens its registry menu', async () => {
    const open = { ...IDLE_INSTALL, open: true, spec: 'dsh-new', registry: { kind: 'custom' as const, url: 'invalid' } }
    const { actions, set } = renderTab({ install: open })
    await fireEvent.click(screen.getByRole('button', { name: en.installRun }))
    expect(actions.runInstall).toHaveBeenCalledOnce()
    await set({ install: { ...open, registryOpen: true, registryError: true } })
    const field = screen.getByRole('textbox', { name: en.registryCustom })
    expect(document.activeElement).toBe(field)
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('alert').textContent).toBe(en.registryCustomInvalid)
    await fireEvent.keyDown(field, { key: 'Escape' })
    expect(actions.toggleRegistryOptions).toHaveBeenCalledOnce()
    expect(actions.closeInstall).not.toHaveBeenCalled()
  })

  it('offers the registries under the spec, folded by default, and picks or types one', async () => {
    const open = { ...IDLE_INSTALL, open: true, registries: REGISTRIES }
    const { actions, set } = renderTab({ install: open })
    // Folded, the toggle names the registry the install asks first, by name alone.
    const toggle = screen.getByRole('button', { name: `${en.registryToggle} ${en.registryOfficial}` })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('radio')).toBeNull()
    await fireEvent.click(toggle)
    expect(actions.toggleRegistryOptions).toHaveBeenCalledTimes(1)
    await set({ install: { ...open, registryOpen: true } })
    expect(screen.getByRole('button', { name: `${en.registryToggle} ${en.registryOfficial}` }).getAttribute('aria-expanded')).toBe('true')
    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(3)
    expect(radios[0]).toHaveProperty('checked', true)
    // The options carry the host each names; the control does not.
    expect(radios.map(radio => radio.parentElement?.textContent)).toEqual([OFFICIAL_OPTION, MIRROR_OPTION, en.registryCustom])
    // The options float from the toggle, so the dialog card itself does not grow.
    expect(screen.getByRole('dialog').contains(screen.getByRole('group', { name: en.registryLegend }))).toBe(false)
    // Escape folds the options without reaching the dialog; a pointer outside them folds them too.
    await fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(actions.toggleRegistryOptions).toHaveBeenCalledTimes(2)
    expect(actions.closeInstall).not.toHaveBeenCalled()
    await fireEvent.pointerDown(document.body)
    expect(actions.toggleRegistryOptions).toHaveBeenCalledTimes(3)
    await fireEvent.pointerDown(screen.getByRole('group', { name: en.registryLegend }))
    expect(actions.toggleRegistryOptions).toHaveBeenCalledTimes(3)
    await fireEvent.click(screen.getByRole('radio', { name: MIRROR_OPTION }))
    expect(actions.chooseRegistry).toHaveBeenLastCalledWith({ kind: 'offered', registry: MIRROR })
    await set({ install: { ...open, registryOpen: true, registry: { kind: 'offered', registry: MIRROR } } })
    expect(screen.getByRole('button', { name: `${en.registryToggle} ${en.registryNpmmirror}` })).toBeTruthy()
    // A typed registry: the radio picks it, the field carries it, and it is asked alone.
    await fireEvent.click(screen.getByRole('radio', { name: new RegExp(en.registryCustom) }))
    expect(actions.chooseRegistry).toHaveBeenLastCalledWith({ kind: 'custom', url: '' })
    await set({ install: { ...open, registryOpen: true, registry: { kind: 'custom', url: 'npm.corp' }, registryError: true } })
    const field = screen.getByRole('textbox', { name: en.registryCustom })
    expect(field).toHaveProperty('value', 'npm.corp')
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('alert').textContent).toBe(en.registryCustomInvalid)
    await fireEvent.change(field, { target: { value: 'https://npm.corp/' } })
    expect(actions.chooseRegistry).toHaveBeenLastCalledWith({ kind: 'custom', url: 'https://npm.corp/' })
    expect(screen.getByRole('button', { name: `${en.registryToggle} ${en.registryCustom}` })).toBeTruthy()
    // Enter in the field installs, once there is a spec.
    await fireEvent.keyDown(field, { key: 'Enter' })
    expect(actions.runInstall).not.toHaveBeenCalled()
    await set({ install: { ...open, spec: 'dsh-x', registryOpen: true, registry: { kind: 'custom', url: 'https://npm.corp/' } } })
    await fireEvent.keyDown(screen.getByRole('textbox', { name: en.registryCustom }), { key: 'Enter' })
    expect(actions.runInstall).toHaveBeenCalledTimes(1)
    // A remembered registry that does not parse as a URL reads as written.
    await set({ install: { ...open, registry: { kind: 'offered', registry: 'garbage' } } })
    expect(screen.getByRole('button', { name: `${en.registryToggle} garbage` })).toBeTruthy()
    // A registry the Host configured that the dictionary does not know reads by its host, listed first.
    const corporate = { registry: 'https://npm.corp.example/', fallbackRegistries: [], resolved: OFFICIAL }
    await set({ install: { ...open, registryOpen: true, registries: corporate, registry: { kind: 'offered', registry: 'https://npm.corp.example/' } } })
    expect(screen.getAllByRole('radio').map(radio => radio.parentElement?.textContent)).toEqual(['npm.corp.example', OFFICIAL_OPTION, en.registryCustom])
    // pnpm's own configuration naming another registry reads by that host, never as npm's own.
    await set({ install: { ...open, registryOpen: true, registries: { ...REGISTRIES, resolved: 'https://npm.corp.example/' } } })
    expect(screen.getByRole('radio', { name: 'npm.corp.example' })).toBeTruthy()
    expect(screen.getByRole('button', { name: `${en.registryToggle} npm.corp.example` })).toBeTruthy()
    // One that names the mirror reads by the mirror's name, and the mirror the Host offers is not listed twice.
    await set({ install: { ...open, registryOpen: true, registries: { ...REGISTRIES, resolved: MIRROR } } })
    expect(screen.getByRole('button', { name: `${en.registryToggle} ${en.registryNpmmirror}` })).toBeTruthy()
    const mirrorLabels = screen.getAllByRole('radio').map(radio => radio.parentElement?.textContent)
    expect(mirrorLabels).toEqual([MIRROR_OPTION, en.registryCustom])
    expect(new Set(mirrorLabels).size).toBe(mirrorLabels.length)
    // A configuration the Host could not read keeps the neutral default name.
    await set({ install: { ...open, registryOpen: true, registries: { ...REGISTRIES, resolved: null } } })
    expect(screen.getByRole('button', { name: `${en.registryToggle} ${en.registryDefault}` })).toBeTruthy()
    // Before the Host answers, only pnpm's own is offered, under the neutral name its unread configuration keeps.
    await set({ install: { ...open, registryOpen: true, registries: null } })
    expect(screen.getAllByRole('radio')).toHaveLength(2)
    expect(screen.getByRole('radio', { name: UNREAD_OPTION })).toBeTruthy()
  })

  it('names the registry each attempt asks while installing, badges each run, and says when every registry failed', async () => {
    const subject = { spec: 'dsh-x', status: 'accepted', kind: 'registry', name: 'dsh-x', bundle: true, registry: null } as const
    const runs = [
      { jobId: 'j1', command: 'pnpm add dsh-x', cwd: '/p', output: 'ERR\n', exitCode: 1 },
      { jobId: 'j2', command: `pnpm add dsh-x --registry=${MIRROR}`, cwd: '/p', output: 'Progress\n' },
    ]
    const { actions, set } = renderTab({
      install: {
        ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'running', subject, runs, detailsOpen: true, attempts: { registries: [null, MIRROR], total: 2 },
      },
    })
    expect(screen.getByRole('status').textContent).toBe(en.installingTitle)
    expect(screen.getByText(en.installAttempt
      .replace('{previous}', en.registryDefault).replace('{registry}', en.registryNpmmirror).replace('{index}', '2').replace('{total}', '2'))).toBeTruthy()
    expect(screen.getByText(en.installAttemptBadge.replace('{index}', '1').replace('{registry}', en.registryDefault))).toBeTruthy()
    expect(screen.getByText(en.installAttemptBadge.replace('{index}', '2').replace('{registry}', en.registryNpmmirror))).toBeTruthy()
    // The first attempt says nothing about a registry before it; a single run carries no badge.
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'running', subject, runs: [runs[0] as never], detailsOpen: true, attempts: { registries: [null], total: 2 } } })
    expect(screen.queryByText(en.installAttemptBadge.replace('{index}', '1').replace('{registry}', en.registryDefault))).toBeNull()
    expect(screen.getByRole('status').parentElement?.textContent).toBe(en.installingTitle)
    // Every registry failed: the failure names them all, and the registries can be changed from here.
    await set({
      install: {
        ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'failed', subject, runs,
        attempts: { registries: [null, MIRROR], total: 2 }, failure: { reason: 'ERR', kind: 'network', failedAt: 'registry' },
      },
    })
    expect(screen.getByText(en.installFailureNetworkAll.replace('{registries}', `${en.registryDefault}, ${en.registryNpmmirror}`))).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: en.installChangeRegistry }))
    expect(actions.changeRegistry).toHaveBeenCalledTimes(1)
    // One registry that failed reads as the plain network failure; a stale copy on it still offers another registry.
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'failed', subject, attempts: { registries: [null], total: 1 }, failure: { reason: 'ERR', kind: 'network', failedAt: 'registry' } } })
    expect(screen.getByText(en.installFailureNetwork)).toBeTruthy()
    expect(screen.getByRole('button', { name: en.installChangeRegistry })).toBeTruthy()
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'failed', subject, attempts: { registries: [null], total: 1 }, failure: { reason: 'ERR', kind: 'not-found', failedAt: 'registry' } } })
    expect(screen.getByRole('button', { name: en.installChangeRegistry })).toBeTruthy()
    // A failure the Host laid at neither offers no other registry.
    await set({ install: { ...IDLE_INSTALL, open: true, spec: 'dsh-x', phase: 'failed', subject, attempts: { registries: [null], total: 1 }, failure: { reason: 'ERR', kind: 'disk-full' } } })
    expect(screen.queryByRole('button', { name: en.installChangeRegistry })).toBeNull()
  })

  it('scrolls only the sidebar rail for a highlighted package without disturbing detail scroll, then lets the mark go', async () => {
    vi.useFakeTimers()
    const scrollIntoView = vi.fn()
    const scrollTo = vi.fn()
    const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView')
    Object.defineProperty(Element.prototype, 'scrollIntoView', { value: scrollIntoView, configurable: true })
    try {
      const { actions, set } = renderTab({ packages: [pkg(), pkg({ name: '@deepseek-ai/dsh-experimental-session-titles-bundle', official: true })] })
      const navigation = screen.getByRole('navigation', { name: en.mineNavigation })
      const rail = navigation.querySelector('[data-plugin-scroll-list]') as HTMLDivElement
      const body = document.querySelector('[data-plugin-body]') as HTMLDivElement
      body.scrollTop = 700
      rail.scrollTop = 100
      Object.defineProperty(rail, 'clientHeight', { value: 200, configurable: true })
      Object.defineProperty(rail, 'scrollTo', { value: scrollTo, configurable: true })
      vi.spyOn(rail, 'getBoundingClientRect').mockReturnValue({ top: 50, height: 200 } as DOMRect)
      // A package the list does not show has nothing to scroll to; the mark still times out.
      await set({ highlight: 'missing' })
      expect(scrollTo).not.toHaveBeenCalled()
      expect(scrollIntoView).not.toHaveBeenCalled()
      await act(() => { vi.advanceTimersByTime(2_400) })
      expect(actions.clearHighlight).toHaveBeenCalledTimes(1)
      const entry = document.querySelector('[data-plugin-package="dsh-better-sidebar"]') as HTMLElement
      vi.spyOn(entry, 'getBoundingClientRect').mockReturnValue({ top: 310, height: 40 } as DOMRect)
      await set({ highlight: 'dsh-better-sidebar' })
      expect(screen.getByRole('heading', { name: en.title, level: 1 })).toBeTruthy()
      expect(entry.hasAttribute('data-plugin-highlight')).toBe(true)
      expect(scrollTo).toHaveBeenCalledWith({ top: 280, behavior: 'smooth' })
      expect(scrollIntoView).not.toHaveBeenCalled()
      expect(body.scrollTop).toBe(700)
      expect(navigation.scrollTop).toBe(0)
      await act(() => { vi.advanceTimersByTime(2_400) })
      expect(actions.clearHighlight).toHaveBeenCalledTimes(2)
      await set({ highlight: null })
      expect(entry.hasAttribute('data-plugin-highlight')).toBe(false)
    } finally {
      if (descriptor === undefined) delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
      else Object.defineProperty(Element.prototype, 'scrollIntoView', descriptor)
      vi.useRealTimers()
    }
  })

  it('highlights only the visible list and does not extend the mark when navigating or refreshing', async () => {
    vi.useFakeTimers()
    const name = '@deepseek-ai/dsh-experimental-session-titles-bundle'
    const voice = '@deepseek-ai/dsh-experimental-voice-input-bundle'
    const scrollTo = vi.fn()
    try {
      const { actions, set } = renderTab({ packages: [
        pkg({ name: voice, official: true }),
        pkg({ name, official: true, enabled: false }),
        pkg({ name: '@deepseek-ai/dsh-subagent-codex', official: true, enabled: false }),
      ] })
      const navigation = screen.getByRole('navigation', { name: en.mineNavigation })
      const rail = navigation.querySelector('[data-plugin-scroll-list]') as HTMLDivElement
      Object.defineProperty(rail, 'scrollTo', { value: scrollTo, configurable: true })
      expect(document.querySelector(`[data-plugin-package="${name}"]`)).toBeNull()
      await set({ highlight: name })
      expect(screen.getByRole('heading', { name: en.title, level: 1 })).toBeTruthy()
      expect(scrollTo).not.toHaveBeenCalled()
      await set({ highlight: null })
      const experimental = document.querySelector('[data-mine-group="experimental"]') as HTMLElement
      await fireEvent.click(within(experimental).getByRole('button', { name: en.mineExpandMore.replace('{count}', '2') }))
      await set({ highlight: name })
      expect(document.querySelector(`[data-plugin-package="${name}"]`)?.hasAttribute('data-plugin-highlight')).toBe(true)
      expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, behavior: 'smooth' })
      await act(() => { vi.advanceTimersByTime(1_600) })
      await fireEvent.click(within(experimental).getByRole('button', { name: en.mineCollapse }))
      expect(document.querySelector(`[data-plugin-package="${name}"]`)).toBeNull()
      expect(scrollTo).toHaveBeenCalledTimes(1)
      await set({ packages: [pkg({ name: voice, official: true }), pkg({ name, official: true, enabled: false })] })
      await act(() => { vi.advanceTimersByTime(799) })
      expect(actions.clearHighlight).not.toHaveBeenCalled()
      await act(() => { vi.advanceTimersByTime(1) })
      expect(actions.clearHighlight).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps edited configuration open and preserves explicit detail navigation after remounting with a highlight', async () => {
    const b = renderTab({ packages: [pkg()] }, { items: [{ id: 'bash', label: 'Shell' }] }, {
      'plugins.item:bash': view => view === 'page' ? h("input", { "aria-label": "Draft setting", defaultValue: "original" }) : null,
    })
    await act(() => { b.navigation.actions.setView({ kind: 'item', id: 'bash' }) })
    const draft = screen.getByRole('textbox', { name: 'Draft setting' })
    await fireEvent.change(draft, { target: { value: 'unsaved change' } })
    await b.set({ highlight: 'dsh-better-sidebar' })
    expect(screen.getByRole('textbox', { name: 'Draft setting' })).toBe(draft)
    expect(draft).toHaveProperty('value', 'unsaved change')

    await b.hidePage()
    await act(() => { b.navigation.actions.setView({ kind: 'package', name: 'dsh-better-sidebar' }) })
    await b.showPage()
    expect(document.querySelector('[data-plugin-detail="dsh-better-sidebar"]')).not.toBeNull()
  })

  it('handles desktop scrollTop fallback, mobile list/detail highlight scrolling, and non-installed tabs cleanly', async () => {
    vi.useFakeTimers()
    const scrollIntoView = vi.fn()
    const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView')
    try {
      const b = renderTab(
        { packages: [pkg()] },
        {},
        { 'plugins.tab:discover': () => h("div", null, ["Discover body"]) },
        {},
        [{ id: 'discover', label: 'Discover' }],
      )
      // Desktop without scrollTo assigns rail.scrollTop directly.
      const navigation = screen.getByRole('navigation', { name: en.mineNavigation })
      const rail = navigation.querySelector('[data-plugin-scroll-list]') as HTMLDivElement
      Object.defineProperty(rail, 'scrollTo', { value: undefined, configurable: true })
      Object.defineProperty(rail, 'clientHeight', { value: 100, configurable: true })
      vi.spyOn(rail, 'getBoundingClientRect').mockReturnValue({ top: 0, height: 100 } as DOMRect)
      const entry = document.querySelector('[data-plugin-package="dsh-better-sidebar"]') as HTMLElement
      vi.spyOn(entry, 'getBoundingClientRect').mockReturnValue({ top: 200, height: 40 } as DOMRect)
      await b.set({ highlight: 'dsh-better-sidebar' })
      expect(rail.scrollTop).toBe(170)

      // Compact mobile list scrolls via scrollIntoView when available and tolerates its absence.
      await b.set({ highlight: null })
      await b.setMineCompact(true)
      Object.defineProperty(Element.prototype, 'scrollIntoView', { value: scrollIntoView, configurable: true })
      await b.set({ highlight: 'dsh-better-sidebar' })
      expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center', behavior: 'smooth' })
      await b.set({ highlight: null })
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
      await b.set({ highlight: 'dsh-better-sidebar' })
      expect(entry.hasAttribute('data-plugin-highlight')).toBe(true)

      // Compact mobile detail hides the rail so highlight does not scroll it.
      await b.set({ highlight: null })
      Object.defineProperty(Element.prototype, 'scrollIntoView', { value: scrollIntoView, configurable: true })
      await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
      await b.set({ highlight: 'dsh-better-sidebar' })
      expect(scrollIntoView).toHaveBeenCalledTimes(1)

      // Contributed tabs have no My Plugins rail; highlighting is a no-op that still clears on timer.
      await b.set({ highlight: null })
      await fireEvent.click(screen.getByRole('tab', { name: 'Discover' }))
      await b.set({ highlight: 'dsh-better-sidebar' })
      expect(scrollIntoView).toHaveBeenCalledTimes(1)
    } finally {
      if (descriptor === undefined) delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
      else Object.defineProperty(Element.prototype, 'scrollIntoView', descriptor)
      vi.useRealTimers()
    }
  })

  it('confirms an uninstall by the package\'s title and runs the action through it', async () => {
    const { actions, set } = renderTab({
      packages: [pkg(), pkg({ name: 'dsh-other' })],
      confirm: { action: 'uninstall', packageName: 'dsh-better-sidebar' },
    })
    expect(screen.getByRole('dialog', { name: en.confirmUninstallTitle.replace('{name}', 'dsh-better-sidebar') })).toBeTruthy()
    expect(screen.getByText(en.confirmUninstallDescription)).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: en.cancel }))
    expect(actions.cancelConfirm).toHaveBeenCalledTimes(1)
    await set({ confirm: { action: 'uninstall', packageName: 'dsh-other' } })
    expect(screen.getByRole('dialog', { name: en.confirmUninstallTitle.replace('{name}', 'dsh-other') })).toBeTruthy()
    await set({ packages: [] })
    expect(screen.getByRole('dialog', { name: en.confirmUninstallTitle.replace('{name}', 'dsh-other') })).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: en.confirmUninstall }))
    expect(actions.confirm).toHaveBeenCalledTimes(1)
  })

  it('words every notice as a toast that dismisses itself', async () => {
    vi.useFakeTimers()
    try {
      const { actions, set } = renderTab({ notice: { kind: 'restart', packageName: 'x', reason: 'no-hmr', seq: 1 } })
      expect(screen.getByRole('alert').textContent).toContain(en.restartNotice.replace('{reason}', en.restartReasonNoHmr))
      // A Host that names no reason still asks for the restart.
      await set({ notice: { kind: 'restart', packageName: 'x', reason: undefined, seq: 4 } })
      expect(screen.getByRole('alert').textContent).toContain(en.restartNotice.replace(' {reason}', ''))
      await set({ notice: { kind: 'overridden', packageName: 'pkg-1', seq: 2 } })
      expect(screen.getByRole('alert').textContent).toContain(en.overriddenNotice.replace('{name}', 'pkg-1'))
      await set({ notice: { kind: 'cancelled', seq: 3 } })
      expect(screen.getByRole('alert').textContent).toContain(en.installCancelled)
      // Only a structured refusal can offer additional information.
      await set({ notice: { kind: 'failed', action: 'enable', reason: 'the tree rejected it', packageName: 'pkg-1', seq: 4 } })
      expect(screen.getByRole('alert').textContent).toBe(en.failedEnable)
      await set({ notice: { kind: 'failed', action: 'uninstall', reason: 'client api: pluginManager/removeBundle failed: Failed to fetch', seq: 11,
        packageName: 'pkg-1' } })
      expect(screen.getByRole('alert').textContent).toBe(en.failedUninstall)
      await set({ notice: { kind: 'failed', action: 'uninstall', error: { code: 'bundle-in-use' }, reason: '', packageName: 'pkg-1', seq: 5 } })
      expect(screen.getByRole('alert').textContent).toContain(en.failedUninstall)
      await set({ notice: { kind: 'failed', action: 'enable', error: { code: 'incompatible-version', incompatible: [INCOMPATIBLE] }, reason: '', packageName: 'pkg-1', seq: 5 } })
      expect(screen.getByRole('alert').textContent).toContain(en.failedEnable)
      await set({ notice: { kind: 'failed', action: 'rowDisable', error: { code: 'operation-error', diagnostic: 'EACCES' }, reason: 'EACCES', packageName: 'pkg-1', seq: 6 } })
      expect(screen.getByRole('alert').textContent).toContain(en.failedRowDisable)
      await set({ notice: { kind: 'failed', action: 'disable', reason: '', packageName: 'pkg-1', seq: 7 } })
      expect(screen.getByRole('alert').textContent).toBe(en.failedDisable)
      await set({ notice: { kind: 'failed', action: 'rowEnable', reason: 'x', packageName: 'pkg-1', seq: 8 } })
      expect(screen.getByRole('alert').textContent).toBe(en.failedRowEnable)
      for (const [index, outcome] of (['done', 'failed', 'unconfirmed', 'applying', 'unknown'] as const).entries()) {
        await set({ notice: { kind: 'install', outcome, seq: 9 + index } })
        const key = ({ done: 'installBackgroundDone', failed: 'installBackgroundFailed', unconfirmed: 'installBackgroundUnconfirmed', applying: 'installBackgroundApplying', unknown: 'installBackgroundUnknown' } as const)[outcome]
        expect(screen.getByRole('alert').textContent).toContain(en[key])
      }
      // No button to press: the toast retires on its own and the store forgets it.
      expect(screen.queryByRole('button', { name: /got it/i })).toBeNull()
      expect(actions.dismissNotice).not.toHaveBeenCalled()
      // The hold grows with the text, up to eight seconds, then the fade.
      await act(() => { vi.advanceTimersByTime(8_000 + 1_000) })
      expect(actions.dismissNotice).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('distinguishes lost results, pending acceptance, and unknown outcomes in both languages', async () => {
    const { actions, set, setLanguage } = renderTab()
    for (const dict of [en, zh]) {
      await setLanguage(dict)
      await set({ install: { ...IDLE_INSTALL, open: true, phase: 'unconfirmed', failure: { reason: 'offline', uncertainty: 'result' } } })
      expect(screen.getByRole('alert').textContent).toBe(dict.installResultUnconfirmed.replace('{reason}', 'offline'))
      await fireEvent.click(screen.getByRole('button', { name: dict.installReconcile }))
      expect(screen.getByRole('button', { name: dict.installCancelAndEdit }).textContent).toBe(dict.installCancelAndEdit)
      await set({ install: { ...IDLE_INSTALL, open: true, phase: 'unconfirmed', failure: { reason: '', uncertainty: 'acceptance' } } })
      expect(screen.getByRole('alert').textContent).toBe(dict.installAwaitingAcceptance)
      expect(screen.queryByRole('button', { name: dict.installReconcile })).toBeNull()
      await set({ install: { ...IDLE_INSTALL, open: true, phase: 'applying', failure: { reason: 'offline', uncertainty: 'cancellation' } } })
      expect(screen.getByRole('alert').textContent).toBe(dict.installApplyingCancellationError.replace('{reason}', 'offline'))
      expect(screen.getByRole('button', { name: dict.installCancel })).toHaveProperty('disabled', true)
      await set({ install: { ...IDLE_INSTALL, open: true, phase: 'unknown' } })
      expect(screen.getByRole('status').textContent).toBe(dict.installUnknownTitle)
      expect(screen.getByText(dict.installUnknownDescription)).toBeTruthy()
      expect(screen.queryByRole('button', { name: dict.installCancel })).toBeNull()
      await fireEvent.click(screen.getByRole('button', { name: dict.installEditAria }))
    }
    expect(actions.reconcileInstall).toHaveBeenCalledTimes(2)
    expect(actions.cancelInstall).toHaveBeenCalledTimes(2)
  })

  it('opens a saved diagnostic from the toast and omits details for empty diagnostics', async () => {
    const { set } = renderTab({})
    await set({ notice: { kind: 'failed', action: 'enable', reason: '', error: { code: 'operation-error', diagnostic: ' ' }, seq: 1 } })
    expect(screen.queryByRole('button', { name: en.packageErrorShow })).toBeNull()
    await set({ notice: { kind: 'failed', action: 'uninstall', error: { code: 'bundle-in-use' }, reason: '', packageName: 'pkg-1', seq: 2 } })
    expect(screen.getByRole('alert').textContent).toBe(en.failedUninstall + ': ' + en.reasonBundleInUse)
    expect(within(screen.getByRole('alert')).queryByRole('button')).toBeNull()
    await set({ notice: { kind: 'failed', action: 'uninstall', error: { code: 'operation-error', diagnostic: 'EACCES' }, reason: '', packageName: 'pkg-1', seq: 3 } })
    expect(screen.getByRole('alert').textContent).toBe(en.failedUninstall + '. ' + en.packageErrorShow)
    await fireEvent.click(screen.getByRole('button', { name: en.packageErrorShow }))
    await set({ notice: null })
    const dialog = screen.getByRole('dialog', { name: en.failedUninstall })
    expect(dialog.textContent).toContain('EACCES')
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    try {
      await act(async () => { await fireEvent.click(within(dialog).getByText(en.terminalCopy)) })
      expect(writeText).toHaveBeenCalledWith('EACCES')
      expect(within(dialog).getByText(en.terminalCopied)).toBeTruthy()
    } finally {
      vi.unstubAllGlobals()
    }
    expect(dialog.textContent).toContain('pkg-1')
    await fireEvent.click(within(dialog).getByText(en.close))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('offers the retained installation and keeps its uncertain state cancellable', async () => {
    const { actions } = renderTab({ install: {
      ...IDLE_INSTALL, open: true, phase: 'unconfirmed', requestId: 'pending-install' as PluginInstallRequestId,
      failure: { reason: 'offline', uncertainty: 'cancellation' },
    } })
    expect(screen.queryByRole('button', { name: en.chooseAddMethod })).toBeNull()
    expect(screen.queryByRole('menu')).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: en.installViewTask }))
    expect(actions.openInstall).toHaveBeenCalledOnce()
    expect(screen.getByRole('status').textContent).toBe(en.installUnconfirmedTitle)
    await fireEvent.click(screen.getByRole('button', { name: en.installCancel }))
    expect(actions.cancelInstall).toHaveBeenCalledOnce()
    await fireEvent.click(screen.getByRole('button', { name: en.installCloseCancels }))
    expect(actions.closeInstall).toHaveBeenCalledOnce()
  })
})

it.each([false, true])('shows progress only for the changing bundle and clears it when settled (enabled=%s)', async (enabled) => {
  const name = 'dsh-better-sidebar'
  const { set, setLanguage, actions } = renderTab({ packages: [pkg({ enabled }), pkg({ name: 'dsh-other' })] })
  await fireEvent.click(screen.getByRole('button', { name }))
  const detail = document.querySelector(`[data-plugin-detail="${name}"]`) as HTMLElement
  const otherRow = document.querySelector('[data-plugin-package="dsh-other"]') as HTMLElement
  const toggle = within(detail).getByRole('switch', { name: `Enable ${name}` })
  const status = within(toggle.parentElement!).getByRole('status')
  expect(status.textContent).toBe('')
  await fireEvent.click(toggle)
  expect(actions.setEnabled).toHaveBeenCalledExactlyOnceWith(name, !enabled)
  await set({ busy: [name] })
  for (const dict of [en, zh]) {
    await setLanguage(dict)
    expect(status.textContent).toBe(dict.applyingChange.replace('{name}', name))
    expect(status.querySelector('[data-state="ongoing"]')).not.toBeNull()
  }
  expect(toggle).toHaveProperty('disabled', true)
  await fireEvent.click(toggle)
  expect(actions.setEnabled).toHaveBeenCalledOnce()
  expect(within(otherRow).queryByRole('switch')).toBeNull()
  await set({ busy: [] })
  expect(within(toggle.parentElement!).getByRole('status')).toBe(status)
  expect(status.textContent).toBe('')
  expect(toggle).toHaveProperty('disabled', false)
})

it.each([false, true])('opens activation guidance details in the settings tab (experimental: %s)', async (experimental) => {
  const name = experimental ? '@deepseek-ai/dsh-experimental-session-titles-bundle' : 'dsh-better-sidebar'
  const bundle = pkg({ name, official: experimental })
  const { set, setDetails, actions } = renderTab({ packages: [{ ...bundle, enabled: false }] }, { bundles: new Set([name]) }, {
    [`plugins.bundle.activation:${name}`]: (_view, owner) => h("button", { onClick: (owner as PluginActivationOwnerProps).onOpenDetails }, ["Go to setup"]),
    [`plugins.bundle.config:${name}`]: () => h("div", null, ["Bundle setup"]),
  })
  await setDetails({ [bundleDetailKey(name, bundle.version, 'en')]: { status: 'ready', detail: { status: 'found', origin: 'locale', path: 'README.md', markdown: '# Guide' } } })
  if (experimental) await fireEvent.click(screen.getByRole('button', { name: en.mineExpandMore.replace('{count}', '1') }))
  await fireEvent.click(screen.getByRole('button', { name }))
  const detail = () => document.querySelector(`[data-plugin-detail="${name}"]`) as HTMLElement
  expect(screen.queryByText('Go to setup')).toBeNull()
  await set({ packages: [bundle] })
  expect(screen.queryByText('Go to setup')).toBeNull()
  await set({ packages: [{ ...bundle, enabled: false }] })
  await fireEvent.click(within(detail()).getByRole('switch'))
  expect(actions.setEnabled).toHaveBeenCalledWith(name, true)
  expect(screen.queryByText('Go to setup')).toBeNull()
  await set({ packages: [bundle], busy: [name] })
  expect(screen.queryByText('Go to setup')).toBeNull()
  await set({ busy: [] })
  await fireEvent.click(within(detail()).getByRole('tab', { name: en.unifiedOverview }))
  await fireEvent.click(screen.getByText('Go to setup'))
  expect(within(detail()).getByRole('tab', { name: en.unifiedSettings }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByText('Bundle setup')).toBeTruthy()
  expect(screen.queryByText('Go to setup')).toBeNull()
})

it('dismisses activation guidance until the user enables the bundle again', async () => {
  const name = 'dsh-better-sidebar'
  const { set } = renderTab({ packages: [pkg({ enabled: false })] }, {}, {
    [`plugins.bundle.activation:${name}`]: (_view, owner) => h("button", { onClick: (owner as PluginActivationOwnerProps).onDismiss }, ["Later"]),
  })
  await fireEvent.click(screen.getByRole('button', { name }))
  const detailSwitch = () => within(document.querySelector(`[data-plugin-detail="${name}"]`) as HTMLElement).getByRole('switch')
  await fireEvent.click(detailSwitch())
  await set({ packages: [pkg()] })
  await fireEvent.click(screen.getByText('Later'))
  await set({ packages: [pkg()] })
  expect(screen.queryByText('Later')).toBeNull()
  await fireEvent.click(detailSwitch())
  await set({ packages: [pkg({ enabled: false })] })
  await fireEvent.click(detailSwitch())
  await set({ packages: [pkg()] })
  expect(screen.getByText('Later')).toBeTruthy()
})

it('keeps activation guidance with the Installed list when a contributed tab enables the bundle', async () => {
  const name = 'dsh-better-sidebar'
  const subject = { spec: `${name}@0.16.0`, status: 'accepted', kind: 'registry', name, bundle: true, registry: null } as const
  const { set } = renderTab({
    install: { ...IDLE_INSTALL, open: true, phase: 'done', subject, installed: name },
  }, { bundles: new Set([name]) }, {
    [`plugins.bundle.activation:${name}`]: () => h("div", null, ["Enable guidance"]),
  }, {}, [{ id: 'discover', label: 'Discover' }])
  await fireEvent.click(screen.getByRole('button', { name: en.installEnableNow }))
  await set({ install: IDLE_INSTALL, packages: [pkg()] })
  expect(screen.getByText('Enable guidance')).toBeTruthy()
  // A contributed tab shows its own content, not guidance for the Installed list.
  await fireEvent.click(screen.getByRole('tab', { name: 'Discover' }))
  expect(screen.queryByText('Enable guidance')).toBeNull()
  await fireEvent.click(screen.getByRole('tab', { name: en.installedTab }))
  expect(screen.getByText('Enable guidance')).toBeTruthy()
})

it('supplies the accepted entry values and atomic mutation action to a custom plugin page', async () => {
  const mutate = vi.fn(async () => true)
  const form: ConfigPageForm = {
    state: { status: 'ready', value: { count: 2 }, base: {}, user: {}, revision: 7, writable: true }, mutate,
  }
  renderTab({}, { items: [{ id: 'custom', label: 'Custom' }] }, {
    'plugins.item:custom': (view, _owner, supplied) => view === 'summary' ? 'Custom summary'
      : h("button", { onClick: () => { void supplied!.mutate([{ op: 'set', path: ['count'], value: 3 }], supplied!.state.revision) } }, ["Save custom"]),
  }, { custom: form })
  await fireEvent.click(screen.getByRole('button', { name: 'Custom' }))
  await fireEvent.click(screen.getByText('Save custom'))
  expect(mutate).toHaveBeenCalledWith([{ op: 'set', path: ['count'], value: 3 }], 7)
})

describe('on-demand Official bundles', async () => {
  const name = '@deepseek-ai/dsh-subagent-codex'
  const title = 'Codex subagent'
  const openCatalog = async () => {
    if (screen.queryByRole('button', { name: title }) === null) {
      await fireEvent.click(screen.getByRole('button', { name: en.mineExpandMore.replace('{count}', '1') }))
    }
    await fireEvent.click(screen.getByRole('button', { name: title }))
  }
  const catalog = (): PackageView => ({ name, meta: { title }, official: true, availability: 'missing', installed: false,
    optional: false, removable: false, enabled: false, rows: [],
    installTarget: { spec: `${name}@2.0.0`, version: '2.0.0' },
  })

  it('keeps one entry in the experimental group before installation, after installation, and after removal', async () => {
    const entry = catalog()
    const { actions, set } = renderTab({ packages: [entry] })
    const assertOfficial = (muted: boolean) => {
      expect(document.querySelector(`[data-plugin-package="${name}"] [data-muted="true"]`) !== null).toBe(muted)
      expect(document.querySelectorAll(`[data-plugin-package="${name}"]`)).toHaveLength(1)
      expect(document.querySelector('[data-mine-group="experimental"]')?.contains(document.querySelector(`[data-plugin-package="${name}"]`))).toBe(true)
      expect(document.querySelector('[data-mine-group="installed"]')).toBeNull()
    }
    await openCatalog()
    assertOfficial(true)
    const detail = () => document.querySelector(`[data-plugin-detail="${name}"]`) as HTMLElement
    expect(within(detail()).getAllByText(en.statusNotInstalled).length).toBeGreaterThanOrEqual(1)
    const install = within(detail()).getByRole('button', { name: en.installActionLabel.replace('{name}', title) })
    expect(within(detail()).queryByRole('switch', { name: en.enableToggle.replace('{name}', title) })).toBeNull()
    await fireEvent.click(install)
    expect(actions.update).toHaveBeenCalledWith(name)
    expect(actions.setEnabled).not.toHaveBeenCalled()
    await set({ packages: [{ ...entry, installed: true, availability: 'profile', enabled: true, removable: true, version: '2.0.0' }] })
    assertOfficial(false)
    await set({ packages: [entry] })
    assertOfficial(true)
  })

  it.each(['checking', 'starting'] as const)('keeps the catalog install button busy while its installation is %s', async (phase) => {
    const entry = catalog()
    renderTab({ packages: [entry], install: { ...IDLE_INSTALL, phase, subject: {
      status: 'accepted', kind: 'registry', name, version: '2.0.0', spec: `${name}@2.0.0`, registry: null,
      bundle: true, selection: true, saveExact: true,
    } } })
    await openCatalog()
    const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
    expect(within(detail).getByRole('button', { name: en.installActionLabel.replace('{name}', title) }).hasAttribute('disabled')).toBe(true)
  })

  it('offers an explicit update while displaying the installed version', async () => {
    const entry = { ...catalog(), installed: true, availability: 'profile' as const, removable: true, version: '1.0.0' }
    const { actions } = renderTab({ packages: [entry] })
    await openCatalog()
    const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
    expect(within(detail).queryByText(en.statusUpdateAvailable)).toBeNull()
    expect(within(detail).getByText('1.0.0')).toBeTruthy()
    expect(within(detail).queryByText(en.sourceTargetVersion)).toBeNull()
    await fireEvent.click(within(detail).getByRole('button', { name: en.updateLabel.replace('{name}', title) }))
    expect(actions.update).toHaveBeenCalledWith(name)
  })

  it.each([undefined, `${name}@1.0.0`])('retains dependency source=%s beside unavailable status and the update action', async (source) => {
    renderTab({ packages: [{ ...catalog(), ...source === undefined ? {} : { source }, installed: true, removable: true, error: { code: 'operation-error', diagnostic: 'Unreadable package files' } }] })
    await openCatalog()
    const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
    expect(within(detail).queryByText(en.statusNotInstalled)).toBeNull()
    if (source !== undefined) expect(within(detail).getByText(source).tagName).toBe('CODE')
    expect(within(detail).queryAllByText(en.statusMissingFiles)).not.toEqual([])
    expect(within(detail).getByRole('button', { name: en.updateLabel.replace('{name}', title) })).toBeTruthy()
  })

  it.each([
    ['link:/current-checkout/codex', `${name}@2.0.0`, true],
    ['link:/current-checkout/codex', 'link:/other-checkout/codex', true],
    ['link:/current-checkout/codex', 'link:/current-checkout/codex', false],
    [`${name}@2.0.0`, 'link:/current-checkout/codex', true],
    [`${name}@2.0.0`, `${name}@^2.0.0`, false],
    [`${name}@2.0.0`, undefined, false],
  ] as const)('offers source replacement from %s with recorded source %s: %s', async (spec, source, expected) => {
    const entry: PackageView = { ...catalog(), installed: true, availability: 'profile', removable: true, version: '2.0.0',
      installTarget: { spec, version: '2.0.0' }, ...source === undefined ? {} : { source } }
    renderTab({ packages: [entry] })
    await openCatalog()
    const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
    expect(within(detail).queryByText(en.statusUpdateAvailable)).toBeNull()
    expect(within(detail).queryByText(en.sourceTargetSpec)).toBeNull()
    expect(within(detail).queryByText(en.sourceTargetVersion)).toBeNull()
    if (source !== undefined) expect(within(detail).getByText(source).tagName).toBe('CODE')
    expect(within(detail).queryByRole('button', { name: en.updateLabel.replace('{name}', title) }) !== null).toBe(expected)
  })

  it.each([
    '@deepseek-ai/dsh-subagent-codex',
    '@deepseek-ai/dsh-subagent-claude-code',
  ])('omits DSH target facts for %s regardless of target equality or installation state', async (packageName) => {
    const source = `link:/plugins/${packageName.split('/').at(-1)}`
    const entry: PackageView = {
      ...catalog(), name: packageName, meta: { title: packageName }, installed: true, availability: 'profile',
      source, version: '2.0.0', installTarget: { spec: source, version: '2.0.0' },
    }
    const { navigation, set } = renderTab({ packages: [entry] })
    await act(() => { navigation.actions.setView({ kind: 'package', name: packageName }) })
    const facts = () => document.querySelector('[data-plugin-source]') as HTMLElement
    const assertTargetsAbsent = () => {
      expect(within(facts()).queryByText(en.sourceTargetSpec)).toBeNull()
      expect(within(facts()).queryByText(en.sourceTargetVersion)).toBeNull()
      expect(within(facts()).getByText(en.sourcePackageName)).toBeTruthy()
    }
    assertTargetsAbsent()
    expect(within(facts()).getByText(source)).toBeTruthy()
    expect(within(facts()).getByText('2.0.0')).toBeTruthy()
    await set({ packages: [{ ...entry, installTarget: { spec: `${packageName}@3.0.0`, version: '3.0.0' } }] })
    assertTargetsAbsent()
    expect(within(facts()).getByText(source)).toBeTruthy()
    await set({ packages: [{ ...catalog(), name: packageName, meta: { title: packageName } }] })
    assertTargetsAbsent()
    expect(within(facts()).getByText(en.sourceNotInstalled)).toBeTruthy()
  })

  it('retains DSH target facts for other packages even when their values repeat current facts', async () => {
    const entry = pkg({ source: 'dsh-better-sidebar@1.0.0', version: '1.0.0',
      installTarget: { spec: 'dsh-better-sidebar@1.0.0', version: '1.0.0' } })
    const { navigation } = renderTab({ packages: [entry] })
    await act(() => { navigation.actions.setView({ kind: 'package', name: entry.name }) })
    const facts = within(document.querySelector('[data-plugin-source]') as HTMLElement)
    expect(facts.getByText(en.sourceTargetSpec)).toBeTruthy()
    expect(facts.getByText(en.sourceTargetVersion)).toBeTruthy()
  })

  it('allows Off while an enabled source bundle has no usable installation target', async () => {
    const { installTarget: _target, ...entry } = catalog()
    const { actions, set } = renderTab({ packages: [{ ...entry, enabled: true,
      error: { code: 'operation-error', diagnostic: 'Source package is not built' } }] })
    await openCatalog()
    const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
    const toggle = within(detail).getByRole('switch', { name: en.enableToggle.replace('{name}', title) })
    expect(toggle.hasAttribute('disabled')).toBe(false)
    await fireEvent.click(toggle)
    expect(actions.setEnabled).toHaveBeenCalledWith(name, false)
    await set({ packages: [{ ...entry, error: { code: 'operation-error', diagnostic: 'Source package is not built' } }] })
    expect(within(detail).getByRole('button', { name: en.installActionLabel.replace('{name}', title) }).hasAttribute('disabled')).toBe(true)
  })

  it('does not present an absent catalog package as built in or as an empty loaded component list', async () => {
    renderTab({ packages: [catalog()] })
    await openCatalog()
    const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
    expect(within(detail).queryByText(en.sourceBuiltIn)).toBeNull()
    expect(within(detail).queryByRole('button', { name: en.uninstallLabel.replace('{name}', title) })).toBeNull()
    expect(detail.querySelector('[data-plugin-rows]')).toBeNull()
  })
})

it('uses the same activation guidance from a package detail switch', async () => {
  const name = 'dsh-better-sidebar'
  const { set, actions } = renderTab({ packages: [pkg({ enabled: false })] }, { bundles: new Set([name]) }, {
    [`plugins.bundle.activation:${name}`]: (_view, owner) => h("button", { onClick: (owner as PluginActivationOwnerProps).onDismiss }, ["Finish setup"]),
    [`plugins.bundle.config:${name}`]: () => h("div", null, ["Bundle setup"]),
  })
  await fireEvent.click(screen.getByRole('button', { name }))
  expect(screen.getByText('Bundle setup')).toBeTruthy()
  const detail = () => document.querySelector(`[data-plugin-detail="${name}"]`) as HTMLElement
  await fireEvent.click(within(detail()).getByRole('switch'))
  expect(actions.setEnabled).toHaveBeenCalledWith(name, true)
  await set({ packages: [pkg()], busy: [name] })
  expect(screen.queryByText('Finish setup')).toBeNull()
  await set({ busy: [] })
  await fireEvent.click(screen.getByText('Finish setup'))
  expect(screen.queryByText('Finish setup')).toBeNull()
  expect(screen.getByText('Bundle setup')).toBeTruthy()
  await fireEvent.click(within(detail()).getByRole('switch'))
  await set({ packages: [pkg({ enabled: false })] })
  expect(screen.queryByText('Finish setup')).toBeNull()
})

it('keeps bundle configuration mounted while its operation is pending', async () => {
  const name = 'dsh-better-sidebar'
  const { set } = renderTab({ packages: [pkg()] }, { bundles: new Set([name]) }, {
    [`plugins.bundle.config:${name}`]: () => h("div", { "data-testid": "bundle-config" }, ["Configuration"]),
  })
  await fireEvent.click(screen.getByRole('button', { name }))
  const panel = screen.getByTestId('bundle-config')
  expect(panel.textContent).toBe('Configuration')
  await set({ busy: [name] })
  expect(screen.getByTestId('bundle-config')).toBe(panel)
  expect(panel.textContent).toBe('Configuration')
  await set({ busy: [] })
  expect(panel.textContent).toBe('Configuration')
})

describe('My Plugins workspace layout, tabs, mobile navigation, and batch update trigger', async () => {
  it.each(['package', 'official package', 'item', 'section'] as const)('keeps the first %s unselected until explicitly opened', async (kind) => {
    const b = renderTab(
      { packages: kind === 'package' || kind === 'official package' ? [pkg({ official: kind === 'official package' })] : [] },
      { items: kind === 'item' ? [{ id: 'custom-tool', label: 'Custom tool' }] : [] },
      {
        'plugins.item:custom-tool': view => view === 'page' ? h("div", { "data-test-item-detail": true }) : null,
        'plugins.section.detail:custom': () => h("div", { "data-test-section-detail": true }),
      },
      {},
      [],
      kind === 'section' ? [{ id: 'custom', snapshot: { label: 'Custom section', entries: [{ id: 'entry', label: 'Custom entry' }] } }] : [],
    )
    const labelByKind = {
      item: 'Custom tool',
      section: 'Custom entry',
      package: 'dsh-better-sidebar',
      'official package': 'dsh-better-sidebar',
    } as const
    const detailSelectorByKind = {
      item: '[data-plugin-item-detail]',
      section: '[data-test-section-detail]',
      package: '[data-plugin-detail]',
      'official package': '[data-plugin-detail]',
    } as const
    const label = labelByKind[kind]
    const detailSelector = detailSelectorByKind[kind]
    expect(b.navigation.getSnapshot().view).toEqual({ kind: 'list' })
    expect(document.querySelector(detailSelector)).toBeNull()
    expect(screen.getByRole('button', { name: label }).hasAttribute('aria-current')).toBe(false)
    expect(screen.getByText('Manage and configure your plugins')).toBeTruthy()
    expect(screen.getByText('Configure official plugins; install and manage other plugins here.')).toBeTruthy()
    const artwork = document.querySelector('span[data-plugin-empty-artwork]')
    expect(artwork?.getAttribute('aria-hidden')).toBe('true')
    expect(artwork?.getAttribute('data-color-scheme')).toBe('light')
    await b.setColorScheme('dark')
    expect(artwork?.getAttribute('data-color-scheme')).toBe('dark')
    await b.setLanguage(zh)
    expect(screen.getByText('管理和配置你的插件')).toBeTruthy()
    expect(screen.getByText('在这里配置官方插件，安装和管理其他插件')).toBeTruthy()
    await b.setLanguage(en)
    await b.hidePage()
    await b.showPage()
    expect(document.querySelector(detailSelector)).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: label }))
    expect(document.querySelector(detailSelector)).not.toBeNull()
    const selected = b.navigation.getSnapshot().view
    await b.hidePage()
    await b.showPage()
    expect(b.navigation.getSnapshot().view).toEqual(selected)
    expect(document.querySelector(detailSelector)).not.toBeNull()
    await act(() => { b.navigation.actions.setView({ kind: 'list' }) })
    expect(document.querySelector(detailSelector)).toBeNull()
    expect(screen.getByText(en.mineSelectTitle)).toBeTruthy()
    await act(() => { b.navigation.actions.setView(selected) })
    expect(document.querySelector(detailSelector)).not.toBeNull()
  })

  it('keeps populated lists unselected after an error while preserving retry and explicit details', async () => {
    const b = renderTab({ status: 'error', packages: [pkg()] })
    expect(document.querySelector('[data-plugin-detail]')).toBeNull()
    expect(screen.getByText(en.mineSelectTitle)).toBeTruthy()
    expect(screen.getByText(en.error)).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: en.retry }))
    expect(b.actions.refresh).toHaveBeenCalledOnce()
    await act(() => { b.navigation.actions.setView({ kind: 'package', name: 'dsh-better-sidebar' }) })
    expect(document.querySelector('[data-plugin-detail="dsh-better-sidebar"]')).not.toBeNull()
    expect(screen.getByText(en.error)).toBeTruthy()
  })

  it('defaults detail tabs to Settings when switching packages and persists the current detail tab across edits', async () => {
    const first = pkg({ name: 'dsh-first', version: '1.0.0' })
    const second = pkg({ name: 'dsh-second', version: '2.0.0' })
    const { navigation, setDetails } = renderTab({ packages: [first, second] })
    await setDetails({
      [bundleDetailKey('dsh-first', '1.0.0', 'en')]: { status: 'ready', detail: { status: 'found', origin: 'locale', path: 'README.md', markdown: '# First' } },
      [bundleDetailKey('dsh-second', '2.0.0', 'en')]: { status: 'ready', detail: { status: 'found', origin: 'locale', path: 'README.md', markdown: '# Second' } },
    })
    expect(document.querySelector('[data-plugin-detail]')).toBeNull()
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-first' }))
    const detail = () => document.querySelector('[data-plugin-detail]') as HTMLElement
    expect(detail().getAttribute('data-plugin-detail')).toBe('dsh-first')
    expect(within(detail()).getByRole('tab', { name: en.unifiedSettings }).getAttribute('aria-selected')).toBe('true')
    await fireEvent.click(within(detail()).getByRole('tab', { name: en.unifiedOverview }))
    expect(within(detail()).getByRole('tab', { name: en.unifiedOverview }).getAttribute('aria-selected')).toBe('true')
    expect(navigation.getSnapshot().detailTabs['dsh-first']).toBe('overview')

    await fireEvent.click(screen.getByRole('button', { name: 'dsh-second' }))
    expect(detail().getAttribute('data-plugin-detail')).toBe('dsh-second')
    expect(within(detail()).getByRole('tab', { name: en.unifiedSettings }).getAttribute('aria-selected')).toBe('true')
    expect(navigation.getSnapshot().detailTabs['dsh-second']).toBe('settings')
  })

  it('shows mobile list -> detail navigation with focus/scroll restoration on compact viewports', async () => {
    const b = renderTab({ packages: [pkg({ name: 'dsh-first' }), pkg({ name: 'dsh-second' })] })
    await b.setMineCompact(true)
    const nav = document.querySelector('nav') as HTMLElement
    const pane = nav.parentElement!.nextElementSibling as HTMLElement
    expect(nav.hidden).toBe(false)
    expect(pane.hidden).toBe(true)
    expect(b.navigation.getSnapshot().view).toEqual({ kind: 'list' })
    expect(document.querySelector('[data-plugin-detail]')).toBeNull()
    expect(within(nav).getByRole('button', { name: 'dsh-first' }).hasAttribute('aria-current')).toBe(false)

    await fireEvent.click(screen.getByRole('button', { name: 'dsh-second' }))
    expect(nav.hidden).toBe(true)
    expect(pane.hidden).toBe(false)
    const back = within(pane).getByRole('button', { name: en.mineBackToList })
    expect(document.activeElement).toBe(back)

    await fireEvent.click(back)
    expect(nav.hidden).toBe(false)
    expect(pane.hidden).toBe(true)
    expect(document.activeElement).toBe(within(nav).getByRole('button', { name: 'dsh-second' }))
  })

  it('keeps inventory read failure and retry visible on mobile before opening any detail', async () => {
    const b = renderTab({ status: 'error', packages: [] })
    await b.setMineCompact(true)
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain(en.error)
    expect(alert.closest('[hidden]')).toBeNull()
    const retry = screen.getByRole('button', { name: en.retry })
    expect(retry.closest('[hidden]')).toBeNull()
    await fireEvent.click(retry)
    expect(b.actions.refresh).toHaveBeenCalledOnce()
  })

  it('resets component row filter when switching directly between packages in the two-column workspace', async () => {
    const manyRows = Array.from({ length: 11 }, (_, index) => row({
      rowId: `row-${index}`,
      moduleName: `dsh-big/mod-${index}`,
      entryId: `entry-${index}` as PluginEntryId,
    }))
    const smallRows = [row({
      rowId: 'only-row',
      moduleName: 'dsh-small/only',
      entryId: 'small-entry' as PluginEntryId,
    })]
    renderTab({
      packages: [
        pkg({ name: 'dsh-big', rows: manyRows }),
        pkg({ name: 'dsh-small', rows: smallRows }),
      ],
    })
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-big' }))
    const filter = screen.getByRole('searchbox', { name: en.partsFilter })
    await fireEvent.change(filter, { target: { value: 'mod-9' } })
    expect(document.querySelectorAll('[data-plugin-row]')).toHaveLength(1)

    await fireEvent.click(screen.getByRole('button', { name: 'dsh-small' }))
    expect(screen.queryByRole('searchbox', { name: en.partsFilter })).toBeNull()
    expect(document.querySelector('[data-plugin-row="small-entry"]')).not.toBeNull()
  })

  it('moves Version/Source into an Information tab at <= 740px detail width and restores side rail when widened', async () => {
    let callback: ResizeObserverCallback | undefined
    const OriginalResizeObserver = globalThis.ResizeObserver
    let width = 820
    globalThis.ResizeObserver = class {
      constructor(cb: ResizeObserverCallback) { callback = cb }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    const rectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => (
      { width, height: 40, top: 0, left: 0, right: width, bottom: 40, x: 0, y: 0, toJSON: () => ({}) }
    ))
    try {
      const b = renderTab({ packages: [pkg({ update: 'registry', version: '0.16.0' })] })
      await b.setDetails({ [bundleDetailKey('dsh-better-sidebar', '0.16.0', 'en')]: { status: 'ready', detail: { status: 'found', origin: 'locale', path: 'README.md', markdown: '# Docs' } } })
      await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
      const detail = () => document.querySelector('[data-plugin-detail]') as HTMLElement
      expect(within(detail()).queryByRole('tab', { name: en.versionsTitle })).toBeNull()
      width = 520
      await act(() => { callback?.([], {} as ResizeObserver) })
      const infoTab = within(detail()).getByRole('tab', { name: en.versionsTitle })
      await fireEvent.click(infoTab)
      expect(infoTab.getAttribute('aria-selected')).toBe('true')
      expect(detail().querySelector('[data-package-info]')?.hasAttribute('hidden')).toBe(false)
      infoTab.focus()
      width = 820
      await act(() => { callback?.([], {} as ResizeObserver) })
      expect(within(detail()).queryByRole('tab', { name: en.versionsTitle })).toBeNull()
      expect(within(detail()).getByRole('tab', { name: en.unifiedSettings }).getAttribute('aria-selected')).toBe('true')
    } finally {
      globalThis.ResizeObserver = OriginalResizeObserver
      rectSpy.mockRestore()
    }
  })

  it('triggers ensureVersions for unselected installed registry plugins and renders pending-update dot when >= 1 updatable', async () => {
    const p1 = pkg({ name: 'dsh-one', update: 'registry', version: '1.0.0', source: 'dsh-one@1.0.0' })
    const p2 = pkg({ name: 'dsh-two', update: 'registry', version: '1.0.0', source: 'dsh-two@1.0.0' })
    const b = renderTab({ packages: [p1, p2] })
    expect(b.actions.ensureVersions).toHaveBeenCalledWith('dsh-two')

    await b.set({
      versions: {
        'dsh-two': {
          phase: 'done',
          checkedAt: 1,
          list: {
            status: 'listed',
            installed: '1.0.0',
            registry: null,
            attempts: [{ registry: null }],
            versions: [{ version: '1.1.0', tags: ['latest'], prerelease: false, bundle: true }],
            omitted: 0,
          },
        },
      },
    })
    expect(document.querySelector('[data-plugin-package="dsh-two"] [role="img"]')).not.toBeNull()

    // Reserved certified icon stays unlit by default on workspace rows.
    expect(document.querySelector('[aria-label="Certified"]')).toBeNull()

    // Selecting a missing package or clearing selection after uninstall shows the neutral select prompt when entries exist,
    // and the empty-install prompt when no entries exist.
    await act(() => { b.navigation.actions.setView({ kind: 'package', name: 'missing-pkg' }) })
    expect(screen.getByText(en.mineSelectTitle)).toBeTruthy()
    await act(() => { b.navigation.actions.setView({ kind: 'empty' }) })
    expect(screen.getByText(en.mineSelectTitle)).toBeTruthy()
    await b.set({ status: 'error', packages: [] })
    expect(screen.getByText(en.mineEmptyTitle)).toBeTruthy()
  })
})

describe('registry versions and updates', async () => {
  const MIRROR = 'https://registry.npmmirror.com/'
  const updatable = (more: Partial<PackageView> = {}): PackageView => pkg({ update: 'registry', version: '0.16.0', source: 'dsh-better-sidebar@0.16.0', ...more })
  const runtime = '0.8.3'
  const listed = (versions: PluginVersion[], attempts: RegistryAttempt[] = [{ registry: null }]): VersionCheck => ({
    phase: 'done', checkedAt: 0,
    list: { status: 'listed', installed: '0.16.0', registry: attempts.at(-1)?.registry ?? null, attempts, versions, omitted: 0 },
  })
  const v = (version: string, more: Partial<PluginVersion> = {}): PluginVersion => ({
    version, tags: [], prerelease: false, bundle: true, ...more,
  })
  const incompatible = (version: string) => ({ name: 'dsh-better-sidebar', version, runtimeVersion: runtime, requirements: { '@deepseek-ai/dsh': '>=0.9.0' } })
  const detail = (): HTMLElement => document.querySelector('[data-plugin-detail]') as HTMLElement
  const section = (): HTMLElement => document.querySelector('[data-plugin-versions]') as HTMLElement
  const open = async (navigation: ReturnType<typeof renderTab>['navigation']) => {
    await act(() => { navigation.actions.setView({ kind: 'package', name: 'dsh-better-sidebar' }) })
  }

  it.each([
    { name: 'upgrade before enable', entry: updatable({ enabled: false }), check: listed([v('1.0.0')]), primary: 'Update to 1.0.0' },
    { name: 'enable without an upgrade', entry: updatable({ enabled: false }), check: listed([]), primary: en.unifiedEnablePlugin },
    { name: 'no primary for an enabled package without updates', entry: updatable(), check: listed([]), primary: undefined },
    { name: 'update target before enable', entry: updatable({ enabled: false, installTarget: { spec: 'dsh-better-sidebar@1.0.0', version: '1.0.0' } }), check: listed([]), primary: en.update },
    { name: 'upgrade before a separate update target', entry: updatable({ enabled: false, installTarget: { spec: 'dsh-better-sidebar@1.0.0', version: '1.0.0' } }), check: listed([v('1.1.0')]), primary: 'Update to 1.1.0' },
  ])('keeps at most one primary detail action: $name', async ({ entry, check, primary }) => {
    const { navigation } = renderTab({ packages: [entry], versions: { 'dsh-better-sidebar': check } })
    await open(navigation)
    const actions = detail().querySelector('[class*="actions"]')!
    const primaryLabels = [...actions.querySelectorAll('button')]
      .filter(button => button.className.includes('primary'))
      .map(button => button.textContent)
    expect(primaryLabels).toEqual(primary === undefined ? [] : [primary])
    const activation = actions.querySelector('[role="switch"]')
    if (activation && primary !== en.unifiedEnablePlugin) expect(activation.className).toContain('outline')
  })

  it('checks once on opening, offers the newest installable version, and lists newer versions when unfolded', async () => {
    const versions = [
      v('2.1.0-beta.1', { prerelease: true, tags: ['next'] }),
      v('2.0.0', { tags: ['latest'], incompatible: incompatible('2.0.0'), publishedAt: '2026-10-10T00:00:00.000Z' }),
      v('1.4.0', { publishedAt: '2026-09-28T08:00:00.000Z' }),
      v('1.3.2', { deprecated: 'use 1.4.0' }),
      v('1.3.1', { bundle: false }),
    ]
    const check = listed(versions, [{ registry: null, problem: 'network', reason: 'ETIMEDOUT' }, { registry: MIRROR }])
    const { actions, navigation } = renderTab({ packages: [updatable()], versions: { 'dsh-better-sidebar': check } })
    expect(screen.getByRole('img', { name: en.statusUpdateAvailable })).toBeTruthy()
    expect(screen.queryByText(en.statusUpdateAvailable)).toBeNull()
    await open(navigation)
    expect(actions.ensureVersions).toHaveBeenCalledWith('dsh-better-sidebar')
    expect(actions.ensureVersions).toHaveBeenCalledOnce()
    expect(within(section()).getByText('Update to 1.4.0 available')).toBeTruthy()
    expect(within(section()).getByText('Published 2026-09-28')).toBeTruthy()
    const upgrade = within(detail()).getAllByRole('button', { name: 'Update to 1.4.0' })[0]!
    expect(upgrade.querySelector('[data-icon="dsw-icon-arrow-big-up-outline-regular"]')).not.toBeNull()
    await fireEvent.click(upgrade)
    expect(actions.openUpdate).toHaveBeenCalledWith('dsh-better-sidebar', '1.4.0')
    const summary = within(section()).getByRole('button', { name: /Update to 1\.4\.0 available/ })
    expect(summary.getAttribute('aria-expanded')).toBe('false')
    await fireEvent.click(summary)
    expect(summary.getAttribute('aria-expanded')).toBe('true')
    const rows = [...section().querySelectorAll('[data-plugin-version]')].map(row => row.getAttribute('data-plugin-version'))
    expect(rows).toEqual(['2.0.0', '1.4.0', '1.3.2', '1.3.1', '0.16.0'])
    const row = (version: string) => section().querySelector(`[data-plugin-version="${version}"]`) as HTMLElement
    expect(within(row('2.0.0')).getByText('Needs @deepseek-ai/dsh >=0.9.0')).toBeTruthy()
    expect(within(row('2.0.0')).queryByRole('button')).toBeNull()
    expect(within(row('1.3.1')).getByText(en.versionsNotBundle)).toBeTruthy()
    expect(within(row('1.3.2')).getByText('use 1.4.0')).toBeTruthy()
    expect(within(row('0.16.0')).getByText(en.versionsInstalledTag)).toBeTruthy()
    await fireEvent.click(within(row('1.3.2')).getByRole('button', { name: 'Update to 1.3.2' }))
    expect(actions.openUpdate).toHaveBeenLastCalledWith('dsh-better-sidebar', '1.3.2')
    // The registry that answered, marked as a fallback after the first one failed.
    expect(within(section()).getByText(en.registryNpmmirror)).toBeTruthy()
    expect(within(section()).getByText(en.versionsFallbackTag)).toBeTruthy()
    await fireEvent.click(within(section()).getByRole('checkbox', { name: en.versionsShowPrerelease }))
    expect(row('2.1.0-beta.1')).toBeTruthy()
    await fireEvent.click(within(section()).getByRole('button', { name: en.versionsRecheck }))
    expect(actions.checkVersions).toHaveBeenCalledWith('dsh-better-sidebar')
    await fireEvent.click(summary)
    expect(row('1.4.0')).toBeNull()
  })

  it.each([
    ['checking', { phase: 'checking' }, en.versionsChecking],
    ['up to date', listed([]), en.versionsLatest],
    ['blocked', listed([v('2.0.0', { incompatible: incompatible('2.0.0') })]), en.versionsBlocked],
    ['not installable', listed([v('1.0.0', { deprecated: 'old' })]), en.versionsNoneInstallable],
  ] as const)('summarizes a %s check', async (_name, check, title) => {
    const { navigation } = renderTab({ packages: [updatable()], versions: { 'dsh-better-sidebar': check } })
    await open(navigation)
    expect(within(section()).getByText(title)).toBeTruthy()
    expect(within(detail()).queryByRole('button', { name: /^Update to / })).toBeNull()
    if (title === en.versionsBlocked) expect(within(section()).getByText(`2.0.0 needs @deepseek-ai/dsh >=0.9.0; this DSH is ${runtime}`)).toBeTruthy()
  })

  it('reports a refused check with the registries asked and a retry', async () => {
    const attempts: RegistryAttempt[] = [
      { registry: null, problem: 'network', reason: 'pnpm view timed out after 20000ms' },
      { registry: MIRROR, problem: 'network', reason: 'getaddrinfo ENOTFOUND registry.npmmirror.com' },
    ]
    const { actions, navigation } = renderTab({ packages: [updatable()], versions: {
      'dsh-better-sidebar': { phase: 'done', checkedAt: 0, list: { status: 'refused', problem: 'network', reason: 'down', attempts } },
    } })
    await open(navigation)
    expect(within(section()).getByText(en.versionsFailedNetwork)).toBeTruthy()
    expect(within(section()).getByText(`${en.registryNpmmirror} ${en.versionsProblemNetwork}`)).toBeTruthy()
    expect(within(section()).queryByRole('button', { name: en.versionsRecheck })).toBeNull()
    await fireEvent.click(within(section()).getByRole('button', { name: en.versionsDetails }))
    expect(within(section()).getByText('getaddrinfo ENOTFOUND registry.npmmirror.com')).toBeTruthy()
    expect(within(section()).getByText(en.versionsPrimaryTag)).toBeTruthy()
    await fireEvent.click(within(section()).getByRole('button', { name: en.retry }))
    expect(actions.checkVersions).toHaveBeenCalledWith('dsh-better-sidebar')
  })

  it('reports a check the transport lost by its words, and lists a single registry\'s answer without a fallback mark', async () => {
    const { navigation, set } = renderTab({ packages: [updatable()], versions: {
      'dsh-better-sidebar': { phase: 'done', checkedAt: 0, list: { status: 'refused', problem: 'unknown', reason: 'socket closed', attempts: [] } },
    } })
    await open(navigation)
    expect(within(section()).getByText(en.versionsFailedOther)).toBeTruthy()
    expect(within(section()).getByText('socket closed')).toBeTruthy()
    expect(within(section()).queryByRole('button', { name: en.versionsDetails })).toBeNull()
    // A refused list can name a registry that answered before a later lookup failed.
    await set({ versions: { 'dsh-better-sidebar': { phase: 'done', checkedAt: 0, list: { status: 'refused', problem: 'unknown', reason: 'boom', attempts: [{ registry: null }] } } } })
    await fireEvent.click(within(section()).getByRole('button', { name: en.versionsDetails }))
    expect(within(section()).getByText(en.registryDefault)).toBeTruthy()
    expect(within(section()).queryByText(en.versionsProblemUnknown)).toBeNull()
    await set({ versions: { 'dsh-better-sidebar': { ...listed([v('0.17.0')]), list: { ...(listed([v('0.17.0')]) as Extract<VersionCheck, { phase: 'done' }>).list, omitted: 3 } } as VersionCheck } })
    expect(within(section()).queryByText(/^Published/)).toBeNull()
    // The section stays unfolded across the new answer.
    expect(within(section()).getByRole('button', { name: /Update to 0\.17\.0 available/ }).getAttribute('aria-expanded')).toBe('true')
    expect(within(section()).getByText('3 more versions newer than the installed one are not listed')).toBeTruthy()
    expect(within(section()).queryByText(en.versionsFallbackTag)).toBeNull()
    expect(within(section()).queryByRole('checkbox')).toBeNull()
  })

  it.each([
    ['linked', pkg({ source: 'link:/dev/dsh-better-sidebar' })],
    ['Git', pkg({ update: 'git', version: '0.16.0', source: 'git+https://git.example/o/plugins.git#aaaaaaa' })],
  ])('shows version information without registry checks for a %s package', async (_name, linked) => {
    const { actions, navigation } = renderTab({ packages: [linked] })
    await open(navigation)
    expect(section()).not.toBeNull()
    expect(within(section()).getByRole('heading').textContent).toBe(en.versionsTitle)
    expect(section()?.querySelector('[class*="versionPanel"]')).toBeNull()
    expect(actions.ensureVersions).not.toHaveBeenCalled()
  })

  it('counts a manual refresh\'s checks on the Refresh button and announces its progress', async () => {
    const second = updatable({ name: 'dsh-second' })
    const { set } = renderTab({ packages: [updatable(), second], refreshStatus: 'refreshing', refreshProgress: { phase: 'loading' } })
    const toolbar = (): HTMLElement => document.querySelector<HTMLElement>('[data-plugin-toolbar]')!
    const note = (): HTMLElement => within(toolbar()).getByRole('status')
    const refresh = (): HTMLElement => within(toolbar()).getByRole('button', { name: en.refresh })
    expect(note().textContent).toBe(en.loading)
    expect(refresh().textContent).toBe(en.refresh)
    await set({ versions: { 'dsh-better-sidebar': listed([]), 'dsh-second': { phase: 'checking' } }, refreshProgress: { phase: 'checking', current: 2, total: 2 } })
    expect(note().textContent).toBe(en.refreshChecking.replace('{current}', '2').replace('{total}', '2'))
    expect(refresh().textContent).toBe(en.refreshCount.replace('{current}', '2').replace('{total}', '2'))
    await set({ versions: { 'dsh-better-sidebar': listed([]), 'dsh-second': listed([]) }, refreshProgress: null })
    expect(within(toolbar()).queryByRole('status')).toBeNull()
    expect(refresh().textContent).toBe(en.refresh)
  })

  const base: UpdateState = {
    packageName: 'dsh-better-sidebar', from: '1.3.0', to: '1.4.0', source: { kind: 'registry', registry: MIRROR }, phase: 'confirm', steps: [], result: null, outputOpen: false,
  }
  const change = (application: ChangeResult['application'], more: Partial<ChangeResult> = {}): ChangeResult => ({
    changed: true, application, stage: 'install', target: 'dsh-better-sidebar', ...more,
  })
  const dialog = (): HTMLElement => screen.getByRole('dialog')

  it('confirms an update with its versions and registry, and runs it', async () => {
    const { actions } = renderTab({ packages: [updatable()], update: base })
    expect(within(dialog()).getByText('1.3.0')).toBeTruthy()
    expect(within(dialog()).getByText(en.registryNpmmirror)).toBeTruthy()
    expect(within(dialog()).getByText(en.updateDescription.replaceAll('{from}', '1.3.0').replace('{to}', '1.4.0'))).toBeTruthy()
    await fireEvent.click(within(dialog()).getByRole('button', { name: en.update }))
    expect(actions.runUpdate).toHaveBeenCalledOnce()
    await fireEvent.click(within(dialog()).getByRole('button', { name: en.cancel }))
    expect(actions.closeUpdate).toHaveBeenCalledOnce()
  })

  it('names a Git update\'s repository as the place it installs from', async () => {
    const source = { kind: 'git', spec: 'git+https://git.example/o/plugins.git#bbbbbbb&path:/packages/sidebar' } as const
    const { set } = renderTab({ packages: [updatable()], update: { ...base, source } })
    expect(within(dialog()).getByText('git.example/o/plugins')).toBeTruthy()
    await set({ update: { ...base, source, phase: 'running', steps: ['checking', 'removing', 'installing'] } })
    expect(within(dialog()).getByText('Install 1.4.0 from git.example/o/plugins')).toBeTruthy()
  })

  it('names a package that left the list by its package name', async () => {
    renderTab({ packages: [], update: base })
    expect(within(dialog()).getByText(en.updateTitle.replace('{name}', 'dsh-better-sidebar'))).toBeTruthy()
  })

  it('follows the running steps and keeps the dialog open', async () => {
    const { actions } = renderTab({ packages: [updatable()], update: { ...base, phase: 'running', steps: ['checking', 'removing'] } })
    const steps = [...dialog().querySelectorAll('li')].map(item => [item.getAttribute('data-state'), item.textContent])
    expect(steps).toEqual([['done', 'Check 1.4.0'], ['running', 'Stop and remove 1.3.0']])
    expect(within(dialog()).getByRole<HTMLButtonElement>('button', { name: en.updateRunning }).disabled).toBe(true)
    await fireEvent.keyDown(document, { key: 'Escape' })
    expect(actions.closeUpdate).not.toHaveBeenCalled()
  })

  it.each([
    ['applied', { step: 'install', result: change('applied') }, 'Updated to 1.4.0', [['done', 'Check 1.4.0'], ['done', `Install 1.4.0 from ${en.registryNpmmirror}`]]],
    ['restart', { step: 'install', result: change('restart-required', { restartReason: 'host-module' }) }, '1.4.0 installed; it takes effect after a restart', [['done', 'Check 1.4.0'], ['done', `Install 1.4.0 from ${en.registryNpmmirror}`]]],
    ['refused', { step: 'check', result: change('failed', { error: { code: 'incompatible-version' } }) }, 'Cannot update to 1.4.0', [['failed', 'Check 1.4.0']]],
    ['removal failure', { step: 'remove', result: change('failed', { stage: 'remove', error: { code: 'operation-error', diagnostic: 'EBUSY' } }) }, 'Could not remove 1.3.0', [['done', 'Check 1.4.0'], ['failed', 'Stop and remove 1.3.0']]],
    ['restored', {
      step: 'install', result: change('failed', { packageResult: { exitCode: 1, output: '\nERR_PNPM_FETCH_404 Not Found', truncated: false, logPath: '/l', kind: 'not-found' } }),
      restore: change('applied'),
    }, 'Update failed; restored 1.3.0', [['done', 'Check 1.4.0'], ['failed', `Install 1.4.0 from ${en.registryNpmmirror}`], ['done', 'Install 1.3.0 again']]],
    ['kept', { step: 'install', result: change('failed', {
      error: { code: 'operation-error', diagnostic: 'ETARGET' }, packageResult: { exitCode: 1, output: 'ETARGET', truncated: false, logPath: '/l' },
    }) }, 'Could not update to 1.4.0', [['done', 'Check 1.4.0'], ['failed', `Install 1.4.0 from ${en.registryNpmmirror}`]]],
    ['broken', { step: 'install', result: change('cancelled'), restore: change('failed', { packageResult: { exitCode: 1, output: 'gone', truncated: false, logPath: '/l' } }) },
      en.updateBroken, [['done', 'Check 1.4.0'], ['failed', `Install 1.4.0 from ${en.registryNpmmirror}`], ['failed', 'Install 1.3.0 again']]],
  ] as const)('reports a %s outcome with the steps its answer implies', async (_name, answer, title, steps) => {
    const result = { from: '1.3.0', to: '1.4.0', ...answer } as PluginUpdateResult
    const { actions } = renderTab({ packages: [updatable()], update: { ...base, phase: 'done', result } })
    expect(within(dialog()).getByText(title)).toBeTruthy()
    expect([...dialog().querySelectorAll('li')].map(item => [item.getAttribute('data-state'), item.textContent])).toEqual(steps)
    const output = within(dialog()).queryByRole('button', { name: en.updateOutput })
    expect(output !== null).toBe(_name === 'restored' || _name === 'broken' || _name === 'kept')
    if (_name === 'kept') expect(within(dialog()).getByText('1.3.0 was not removed and stays in use. ETARGET')).toBeTruthy()
    if (output !== null) {
      await fireEvent.click(output)
      expect(actions.toggleUpdateOutput).toHaveBeenCalledOnce()
    }
    await fireEvent.click(within(dialog()).getByRole('button', { name: en.updateFinish }))
    expect(actions.closeUpdate).toHaveBeenCalledOnce()
    await fireEvent.keyDown(document, { key: 'Escape' })
    expect(actions.closeUpdate).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['a typed refusal', { code: 'unexpected-package' as const }, `1.4.0 failed to install; 1.3.0 was installed again. ${en.reasonUnexpectedPackage}`],
    ['pnpm\'s own failure', { code: 'operation-error' as const, diagnostic: 'ERR_PNPM_FETCH_404' }, '1.4.0 failed to install; 1.3.0 was installed again.'],
  ])('says why a restored update failed for %s', async (_name, error, detail) => {
    renderTab({ packages: [updatable()], update: {
      ...base, phase: 'done', result: { from: '1.3.0', to: '1.4.0', step: 'install', result: change('failed', { error }), restore: change('applied') },
    } })
    expect(within(dialog()).getByText(detail)).toBeTruthy()
  })

  it('lists the steps the answer implies beside the announced ones', async () => {
    renderTab({ packages: [updatable()], update: {
      ...base, phase: 'done', steps: ['checking', 'removing'],
      result: { from: '1.3.0', to: '1.4.0', step: 'install', result: change('failed'), restore: change('applied') },
    } })
    expect([...dialog().querySelectorAll('li')].map(item => item.getAttribute('data-state'))).toEqual(['done', 'done', 'failed', 'done'])
  })

  it('offers to allow the scripts pnpm blocked for the target and names them once the update succeeds', async () => {
    const blocked = change('failed', { pendingBuilds: ['native', '@scope/other'], packageResult: { exitCode: 1, output: 'ERR_PNPM_IGNORED_BUILDS', truncated: false, logPath: '/l', kind: 'build-blocked' } })
    const { actions, set } = renderTab({ packages: [updatable()], update: {
      ...base, phase: 'done', result: { from: '1.3.0', to: '1.4.0', step: 'install', result: blocked, restore: change('applied') },
    } })
    const approval = within(dialog()).getByRole('group', { name: en.installApprovalTitle })
    expect([...approval.querySelectorAll('code')].map(item => item.textContent)).toEqual(['native', '@scope/other'])
    await fireEvent.click(within(approval).getByRole('button', { name: en.installApproveAndRetry }))
    expect(actions.approveUpdateBuildsAndRetry).toHaveBeenCalledOnce()
    // A package the reinstallation left uninstalled is not updated again.
    await set({ update: { ...base, phase: 'done', result: { from: '1.3.0', to: '1.4.0', step: 'install', result: blocked, restore: change('failed') } } })
    expect(within(dialog()).queryByRole('group', { name: en.installApprovalTitle })).toBeNull()
    // A failure the reinstallation reports offers nothing: only the target's installation is retried with approval.
    await set({ update: { ...base, phase: 'done', result: { from: '1.3.0', to: '1.4.0', step: 'check', result: { ...blocked, changed: false } } } })
    expect(within(dialog()).queryByRole('group', { name: en.installApprovalTitle })).toBeNull()
    await set({ update: { ...base, phase: 'done', result: { from: '1.3.0', to: '1.4.0', step: 'install', result: change('applied', { approvedBuilds: ['native'] }) } } })
    expect(within(dialog()).getByText(en.installDoneApproved.replace('{names}', 'native'))).toBeTruthy()
    expect(within(dialog()).queryByRole('group', { name: en.installApprovalTitle })).toBeNull()
  })

  it('shows a failed run\'s output once unfolded and an unknown outcome after a lost answer', async () => {
    const failedRun = change('failed', { packageResult: { exitCode: 1, output: 'ERR_PNPM_FETCH_404', truncated: false, logPath: '/l' } })
    const { set } = renderTab({ packages: [updatable()], update: {
      ...base, phase: 'done', outputOpen: true, steps: ['checking', 'removing', 'installing', 'restoring'],
      result: { from: '1.3.0', to: '1.4.0', step: 'install', result: failedRun, restore: change('restart-required') },
    } })
    expect(within(dialog()).getByText('ERR_PNPM_FETCH_404').tagName).toBe('PRE')
    await set({ update: { ...base, phase: 'done', steps: ['checking', 'removing'], lost: 'socket closed' } })
    expect(within(dialog()).getByText(en.updateLost)).toBeTruthy()
    expect([...dialog().querySelectorAll('li')].map(item => item.getAttribute('data-state'))).toEqual(['done', 'unknown'])
  })
})

it('handles compact transitions across contributed tabs, hidden focus recovery, missing selections, claimed closes, and absent files', async () => {
  let callback: ResizeObserverCallback | undefined
  const OriginalResizeObserver = globalThis.ResizeObserver
  const width = 520
  globalThis.ResizeObserver = class {
    constructor(cb: ResizeObserverCallback) { callback = cb }
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  const rectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => (
    { width, height: 40, top: 0, left: 0, right: width, bottom: 40, x: 0, y: 0, toJSON: () => ({}) }
  ))
  try {
    const b = renderTab(
      { packages: [pkg({ availability: 'missing', installed: false, official: true }), pkg({ name: 'dsh-local', enabled: false })] },
      { sections: [{ id: 'local-sec', label: 'Local settings', module: 'dsh-local' }] },
      {
        'plugins.tab:discover': () => 'Discover',
        'settings.section:local-sec': (_view, owner) => (
          h("button", { type: "button", onClick: (owner as SettingsSectionOwnerProps).close }, ["Close section"])
        ),
      },
      {},
      [{ id: 'discover', label: 'Discover' }],
    )
    // Absent package without Overview keeps Version/Source visible without tabs;
    // with Overview it exposes the Information tab at <= 740px.
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
    await act(() => { callback?.([], {} as ResizeObserver) })
    const detail = document.querySelector('[data-plugin-detail="dsh-better-sidebar"]') as HTMLElement
    expect(within(detail).queryByRole('tab')).toBeNull()
    expect(detail.querySelector('[data-package-info]')?.hasAttribute('hidden')).toBe(false)
    await b.setDetails({ [bundleDetailKey('dsh-better-sidebar', '0.16.0', 'en')]: { status: 'ready', detail: { status: 'found', origin: 'locale', path: 'README.md', markdown: '# Missing pkg' } } })
    expect(within(detail).queryByRole('tab', { name: en.unifiedSettings })).toBeNull()
    expect(within(detail).getByRole('tab', { name: en.versionsTitle })).toBeTruthy()

    // Enabling a plugin sets activation jump once, then stays stable across tab switches.
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-local' }))
    await fireEvent.click(within(document.querySelector('[data-plugin-detail="dsh-local"]') as HTMLElement).getByRole('switch'))
    await b.set({ packages: [pkg({ availability: 'missing', installed: false, official: true }), pkg({ name: 'dsh-local', enabled: true })] })
    await fireEvent.click(screen.getByRole('tab', { name: 'Discover' }))
    await b.setMineCompact(true)
    await b.setMineCompact(false)
    await fireEvent.click(screen.getByRole('tab', { name: en.installedTab }))

    // Shrinking viewport while detail control holds focus recovers focus to sidebar without scrolling.
    const detailSwitch = within(document.querySelector('[data-plugin-detail="dsh-local"]') as HTMLElement).getByRole('switch')
    detailSwitch.focus()
    await b.setMineCompact(true)
    expect(document.activeElement).not.toBe(detailSwitch)

    // Opening mobile detail and closing via claimed settings section returns cleanly to list.
    await fireEvent.click(screen.getByRole('button', { name: 'dsh-local' }))
    await fireEvent.click(screen.getByRole('button', { name: 'Close section' }))
    expect((document.querySelector('nav') as HTMLElement).hidden).toBe(false)

    // Returning from an unknown package view falls back to the first navigation button.
    await act(() => { b.navigation.actions.setView({ kind: 'package', name: 'missing-pkg' }) })
    await fireEvent.click(screen.getByRole('button', { name: en.mineBackToList }))
    expect((document.querySelector('nav') as HTMLElement).hidden).toBe(false)
  } finally {
    globalThis.ResizeObserver = OriginalResizeObserver
    rectSpy.mockRestore()
  }
})

it('renders contributed workspace sections before Experimental with header action, package deduplication, navigation, and detail callbacks', async () => {
  const onToggleCustom = vi.fn()
  const feishuPkg = pkg({ name: '@deepseek-ai/dsh-feishu', official: false, enabled: true, installed: true })
  const expPkg = pkg({ name: 'dsh-exp', official: true, enabled: false, installed: false })
  const section: ContributedSection = {
    id: 'connectors',
    snapshot: {
      label: 'Connectors',
      ownedPackages: ['@deepseek-ai/dsh-feishu', '@deepseek-ai/dsh-linear'],
      initiallyVisibleCount: 2,
      action: { id: 'add-server', label: 'Add MCP server', entryId: 'new' },
      entries: [
        { id: 'official:feishu', label: 'Feishu', packageName: '@deepseek-ai/dsh-feishu', enabled: true, iconSrc: '/feishu.svg' },
        { id: 'official:linear', label: 'Linear', packageName: '@deepseek-ai/dsh-linear', enabled: false, iconSrc: '/linear.svg' },
        { id: 'official:notion', label: 'Notion', packageName: '@deepseek-ai/dsh-notion', enabled: false, iconSrc: '/notion.svg' },
        {
          id: 'server:mcp-server-docs',
          label: 'docs',
          enabled: true,
          toggle: { checked: true, label: 'Enable docs', onChange: onToggleCustom },
        },
      ],
    },
  }
  const b = renderTab(
    { packages: [feishuPkg, expPkg] },
    {},
    {
      'plugins.section.detail:connectors': (_view, owner) => {
        const detail = owner as {
          entryId: string
          openPackage: (name: string) => void
          selectEntry: (entryId: string) => void
          clearSelection: () => void
        }
        return (
          h("div", { "data-section-detail": detail.entryId }, [h("button", { type: "button", onClick: () => { detail.openPackage('@deepseek-ai/dsh-feishu') } }, ["open-feishu"]), h("button", { type: "button", onClick: () => { detail.selectEntry('server:mcp-server-docs') } }, ["select-docs"]), h("button", { type: "button", onClick: () => { detail.clearSelection() } }, ["clear-selection"])])
        )
      },
    },
    {},
    [],
    [section],
  )

  // Group order: connectors appears before experimental; installed is empty because feishu is owned by connectors.
  const groups = [...document.querySelectorAll('[data-mine-group]')].map(el => el.getAttribute('data-mine-group'))
  expect(groups).toEqual(['connectors', 'experimental'])
  expect(document.querySelector('[data-plugin-detail]')).toBeNull()
  expect(document.querySelector('[data-section-detail]')).toBeNull()
  expect(screen.getByText(en.mineSelectTitle)).toBeTruthy()
  await fireEvent.click(screen.getByRole('button', { name: 'Feishu' }))
  expect(document.querySelector('[data-plugin-detail="@deepseek-ai/dsh-feishu"]')).not.toBeNull()
  // Disabled entries fold past the cap; expanding reveals them, and selecting keeps Linear last when collapsed.
  expect(screen.queryByRole('button', { name: 'Linear' })).toBeNull()
  const connectorsGroup = document.querySelector('[data-mine-group="connectors"]') as HTMLElement
  await fireEvent.click(within(connectorsGroup).getByRole('button', { name: en.mineExpandMore.replace('{count}', '2') }))

  // Selecting an uninstalled official connector renders the section detail slot.
  await fireEvent.click(screen.getByRole('button', { name: 'Linear' }))
  expect(document.querySelector('[data-section-detail="official:linear"]')).not.toBeNull()
  await fireEvent.click(within(connectorsGroup).getByRole('button', { name: en.mineCollapse }))
  expect([...connectorsGroup.querySelectorAll('[data-enabled] > button:first-child')].map(el => el.textContent)).toEqual(['Feishu', 'docs', 'Linear'])

  // Section detail callbacks navigate cleanly.
  await fireEvent.click(screen.getByRole('button', { name: 'select-docs' }))
  expect(document.querySelector('[data-section-detail="server:mcp-server-docs"]')).not.toBeNull()
  await fireEvent.click(screen.getByRole('button', { name: 'open-feishu' }))
  expect(document.querySelector('[data-plugin-detail="@deepseek-ai/dsh-feishu"]')).not.toBeNull()

  // Clicking the `+` header action selects the action entry id (also in compact mode).
  await b.setMineCompact(true)
  await fireEvent.click(screen.getByRole('button', { name: en.mineBackToList }))
  await fireEvent.click(screen.getByRole('button', { name: 'Add MCP server' }))
  expect(document.querySelector('[data-section-detail="new"]')).not.toBeNull()
  await b.setMineCompact(false)

  await fireEvent.click(screen.getByRole('switch', { name: 'Enable docs' }))
  expect(onToggleCustom).toHaveBeenCalledWith(false)

  // A contributed section header action with menu items forwards them to the workspace menu.
  const onMenuAction = vi.fn()
  await b.setSections([{
    ...section,
    snapshot: {
      ...section.snapshot,
      action: { id: 'add-server', label: 'Add MCP server', items: [{ id: 'create', label: 'Create server', onSelect: onMenuAction }] },
    },
  }])
  await fireEvent.click(screen.getByRole('button', { name: 'Add MCP server' }))
  await fireEvent.click(screen.getByRole('menuitem', { name: 'Create server' }))
  expect(onMenuAction).toHaveBeenCalledOnce()

  // Clearing selection shows the empty workspace placeholder.
  await fireEvent.click(screen.getByRole('button', { name: 'clear-selection' }))
  expect(document.querySelector('[data-section-detail]')).toBeNull()

  // Returning to the list leaves a custom section entry unselected.
  await b.set({ packages: [] })
  await b.setSections([{
    id: 'connectors',
    snapshot: {
      label: 'Connectors',
      action: { id: 'add-server', label: 'Add MCP server', entryId: 'new' },
      entries: [{
        id: 'custom-only',
        label: 'Custom entry',
        toggle: { checked: false, disabled: true, label: 'Enable custom', onChange: vi.fn() },
      }],
    },
  }])
  await act(() => { b.navigation.actions.setView({ kind: 'list' }) })
  expect(document.querySelector('[data-section-detail]')).toBeNull()
  expect(screen.getByText(en.mineSelectTitle)).toBeTruthy()
  expect(screen.getByRole('switch', { name: 'Enable custom' })).toHaveProperty('disabled', true)
  await fireEvent.click(screen.getByRole('button', { name: 'Custom entry' }))
  expect(document.querySelector('[data-section-detail="custom-only"]')).not.toBeNull()

  await b.setSections([{
    id: 'connectors',
    snapshot: {
      label: 'Connectors',
      action: { id: 'add-server', label: 'Add MCP server', entryId: 'new' },
      entries: [],
    },
  }])
  expect(document.querySelector('[data-mine-group="connectors"]')).not.toBeNull()
  // A section without action or entries is omitted.
  await b.setSections([{ id: 'empty', snapshot: { label: 'Empty', entries: [] } }])
  expect(document.querySelector('[data-mine-group="empty"]')).toBeNull()
})

it('renders detail activation buttons without sidebar switches', async () => {
  const b = renderTab({ packages: [pkg({ enabled: false })] })
  await fireEvent.click(screen.getByRole('button', { name: 'dsh-better-sidebar' }))
  const detail = document.querySelector('[data-plugin-detail]') as HTMLElement
  const action = within(detail).getByRole('switch', { name: 'Enable dsh-better-sidebar' })
  expect(action.tagName).toBe('BUTTON')
  expect(action.textContent).toBe(en.unifiedEnablePlugin)
  expect(action.querySelector('[data-icon="dsw-icon-enable-fill-medium"]')?.getAttribute('width')).toBe('13')
  expect(action.querySelector('[data-icon="dsw-icon-enable-fill-medium"]')?.getAttribute('height')).toBe('13')
  await fireEvent.click(action)
  expect(b.actions.setEnabled).toHaveBeenCalledWith('dsh-better-sidebar', true)
  await b.set({ packages: [pkg({ enabled: true })] })
  expect(action.textContent).toBe(en.unifiedDisablePlugin)
  expect(action.querySelector('[data-icon="dsw-icon-disable-outline-regular"]')).not.toBeNull()
  await fireEvent.click(action)
  expect(b.actions.setEnabled).toHaveBeenCalledWith('dsh-better-sidebar', false)
  const row = document.querySelector('[data-plugin-package="dsh-better-sidebar"]') as HTMLElement
  expect(within(row).queryByRole('switch')).toBeNull()
})

it('keeps detail activation controls scoped to the selected package', async () => {
  const first = pkg({ name: 'dsh-alpha', official: false, enabled: true, installed: true })
  const second = pkg({ name: 'dsh-beta', official: false, enabled: false, installed: true })
  renderTab({ packages: [first, second] })
  await fireEvent.click(screen.getByRole('button', { name: 'dsh-alpha' }))
  const firstSwitch = within(document.querySelector('[data-plugin-detail="dsh-alpha"]') as HTMLElement).getByRole('switch')
  expect(firstSwitch.getAttribute('aria-checked')).toBe('true')
  await fireEvent.click(screen.getByRole('button', { name: 'dsh-beta' }))
  const secondSwitch = within(document.querySelector('[data-plugin-detail="dsh-beta"]') as HTMLElement).getByRole('switch')
  expect(secondSwitch.getAttribute('aria-checked')).toBe('false')
  expect(secondSwitch).not.toBe(firstSwitch)
})

it('remembers sidebar group expansion and navigation/detail scroll offsets across remounts and tab switches', async () => {
  const packages = Array.from({ length: 12 }, (_, index) => pkg({
    name: `dsh-plugin-${String(index + 1).padStart(2, '0')}`,
    official: false,
    installed: true,
    enabled: true,
  }))
  const b = renderTab({ packages }, {}, { 'plugins.tab:discover': () => h("div", null, ["Discover body"]) }, {}, [{ id: 'discover', label: 'Discover' }])
  const installedGroup = () => within(document.querySelector('[data-mine-group="installed"]') as HTMLElement)
  await fireEvent.click(installedGroup().getByRole('button', { name: en.mineExpandMore.replace('{count}', '2') }))
  expect(b.navigation.getSnapshot().expandedGroups).toEqual(['installed'])
  await fireEvent.click(screen.getByRole('button', { name: 'dsh-plugin-12' }))

  const scrollList = () => screen.getByRole('navigation', { name: en.mineNavigation }).querySelector<HTMLElement>('[data-quiet-bars]')!
  const body = document.querySelector('[data-plugin-body]') as HTMLDivElement
  scrollList().scrollTop = 240
  await fireEvent.scroll(scrollList())
  body.scrollTop = 310
  await fireEvent.scroll(body)

  // Simulate switching to a Session (page unmounts) and returning to Plugins.
  await b.hidePage()
  expect(b.navigation.getSnapshot()).toMatchObject({
    view: { kind: 'package', name: 'dsh-plugin-12' },
    expandedGroups: ['installed'],
    navScrollTop: 240,
    detailScrollTop: 310,
  })
  await b.showPage()
  expect(document.querySelector('[data-plugin-detail="dsh-plugin-12"]')).not.toBeNull()
  expect(installedGroup().getByRole('button', { name: en.mineCollapse })).toBeTruthy()
  expect(scrollList().scrollTop).toBe(240)
  expect((document.querySelector('[data-plugin-body]') as HTMLDivElement).scrollTop).toBe(310)

  // Switching to a contributed tab and scrolling there does not overwrite Installed's saved detail scroll.
  await fireEvent.click(screen.getByRole('tab', { name: 'Discover' }))
  const discoverBody = document.querySelector('[data-plugin-body]') as HTMLDivElement
  discoverBody.scrollTop = 90
  await fireEvent.scroll(discoverBody)
  await fireEvent.click(screen.getByRole('tab', { name: en.installedTab }))
  expect(scrollList().scrollTop).toBe(240)
  expect((document.querySelector('[data-plugin-body]') as HTMLDivElement).scrollTop).toBe(310)

  // Selecting another plugin resets detail scroll to the top, and returning from a scrolled contributed tab restores 0.
  await fireEvent.click(screen.getByRole('button', { name: 'dsh-plugin-01' }))
  expect((document.querySelector('[data-plugin-body]') as HTMLDivElement).scrollTop).toBe(0)
  expect(b.navigation.getSnapshot().detailScrollTop).toBe(0)
  await fireEvent.click(screen.getByRole('tab', { name: 'Discover' }))
  const scrolledDiscoverBody = document.querySelector('[data-plugin-body]') as HTMLDivElement
  scrolledDiscoverBody.scrollTop = 300
  await fireEvent.scroll(scrolledDiscoverBody)
  await fireEvent.click(screen.getByRole('tab', { name: en.installedTab }))
  expect((document.querySelector('[data-plugin-body]') as HTMLDivElement).scrollTop).toBe(0)
  await fireEvent.click(installedGroup().getByRole('button', { name: en.mineCollapse }))
  expect(b.navigation.getSnapshot().expandedGroups).toEqual([])

  // Resizing the desktop sidebar updates the workspace CSS variable within [228, 320] and hides on compact layouts.
  const workspace = document.querySelector('[data-plugin-body] > div:last-child') as HTMLDivElement
  expect(workspace.style.getPropertyValue('--mine-sidebar-width')).toBe('')
  const handle = screen.getByRole('separator', { name: en.mineResizeSidebar })
  await fireEvent.keyDown(handle, { key: 'End' })
  expect(b.navigation.getSnapshot().sidebarWidth).toBe(320)
  expect(workspace.style.getPropertyValue('--mine-sidebar-width')).toBe('320px')
  await b.setMineCompact(true)
  expect(screen.queryByRole('separator', { name: en.mineResizeSidebar })).toBeNull()
  expect(workspace.style.getPropertyValue('--mine-sidebar-width')).toBe('')
})
