/** Optional Computer Use controls mounted through existing plugin-page and overlay slots. */
import { h } from 'vue'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-cua/remote'
import type { TypertRemoteContribution } from '@deepseek-ai/dsh-typert-protocol'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-resources/client'
import { IconCursorOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer-vue/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout-vue/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-session-panel-vue/client'
import type { ComposerChainProps } from '@deepseek-ai/dsh-client-ui-conversation-vue/client'
import { ApplicationApproval, selectApplicationApproval } from './ApplicationApproval.tsx'
import { appIconResource } from './app-icon-resource.ts'
import { PermissionController } from './controller.ts'
import { PermissionPanel, PermissionSetup, PermissionToast } from './PermissionPanel.tsx'
import { sessionAppsResource } from './session-apps-resource.ts'
import { COMPUTER_USE_ACTIVITY_ID, observeSessionAppsActivity } from './app-activity.ts'
import { en, ja, es, fr, de, ru, pt, NS, zh, type CuaPermissionLocaleKey } from './locales.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Native permission controls and application consent. */
    cuaPermissions: CuaPermissionLocaleKey
  }
}

/** Existing browser registries needed by the optional permission UI. */
export const inject = ['remote', 'slots', 'locale', 'configForms']

/** 16px Computer use glyph rendered on the Session header island. */
function CuaActivityIcon() {
  return h(IconCursorOutlineRegular, { size: 16 })
}

/**
 * Mount the optional permission Remote and its browser controls.
 * @param ctx Browser plugin context.
 * @param contribution Generated permission Remote definitions.
 * @returns Cleanup for the optional Remote and UI registrations.
 */
export async function mountCuaPermissions(ctx: Context, contribution: TypertRemoteContribution): Promise<() => Promise<void>> {
  const transport = ctx.plugin(async (owner) => { await owner.remote.$mount(contribution) })
  const ui = ctx.inject(['remote.cuaAccess', 'remote.pluginInventory', 'slots', 'locale'], (ctx) => {
    ctx.effect(() => ctx.locale.register(NS, { en, zh, ja, es, fr, de, ru, pt }))
    const controller = new PermissionController(ctx.remote.cuaAccess, () => ctx.locale.getSnapshot().active, async () => {
      const result = await ctx.remote.pluginInventory.list()
      if (!result.ok) return result
      return { ok: true, value: result.value.entries.some(entry => entry.enabled && entry.moduleName === '@deepseek-ai/dsh-cua-windows') }
    })
    const face = controller.face()
    ctx.slots.inject('conversation.composer', () => ctx.slots.register({
      name: 'conversation.composer', priority: -1, locale: NS,
      select: ({ pendingInteraction }: ComposerChainProps) => selectApplicationApproval(pendingInteraction),
      inject: () => ({ resolveText: (text: { en: string; [locale: string]: string }) => ctx.locale.resolveText(text) }),
    }, ApplicationApproval))
    ctx.inject(['pluginChanges'], (scope) => {
      const changes = scope.pluginChanges.bundle('@deepseek-ai/dsh-cua-bundle')
      const synchronize = () => { controller.setChanging(changes.getSnapshot()) }
      synchronize()
      scope.effect(() => {
        const unsubscribe = changes.subscribe(synchronize)
        return () => { unsubscribe(); controller.setChanging(false) }
      })
    })
    const preset = ctx.configForms.get<{ default: string; selectedDefault?: string }>('agent-preset-registry')
    const settings = {
      ...face,
      hooks: { ...face.hooks, cuaDefaultPreset: preset },
      setPtcDefault: () => preset.set('selectedDefault', 'ptc'),
      setPersistentPtc: async () => {
        const result = await ctx.remote.cuaAccess.enablePersistentPtc(); if (!result.ok) throw result.error
        face.refresh()
        return true
      },
    }
    ctx.effect(() => () => controller.dispose())
    ctx.on('connection/reset', face.refresh)
    ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
      name: 'plugins.bundle.config', key: '@deepseek-ai/dsh-cua-bundle', locale: NS, inject: () => settings,
    }, PermissionPanel))
    ctx.slots.inject('plugins.bundle.activation', () => ctx.slots.register({
      name: 'plugins.bundle.activation', key: '@deepseek-ai/dsh-cua-bundle', locale: NS, inject: () => face,
    }, PermissionSetup))
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({
      name: 'shell.overlay', id: 'cua-permission-outcome', locale: NS, inject: () => face,
    }, PermissionToast))
    // Live applications this Session operated on through Computer Use and each application's native icon.
    ctx.inject(['resources'], (scope) => {
      const t = ctx.locale.bind(NS)
      const icons = appIconResource(scope.remote.cuaAccess)
      const apps = sessionAppsResource(scope.remote.cuaAccess)
      scope.effect(() => scope.resources.register(icons.provider), 'cua: application icon resource')
      scope.effect(() => scope.resources.register(apps.provider), 'cua: session applications resource')
      scope.on('connection/reset', () => { icons.refresh(); apps.refresh() })
      scope.inject(['sessionPanelActivities'], (panelScope) => {
        panelScope.effect(() => panelScope.sessionPanelActivities.register({
          id: COMPUTER_USE_ACTIVITY_ID,
          order: 400,
          title: () => t('apps.section'),
          observe: sessionId => observeSessionAppsActivity(
            scope.resources, ctx.locale, sessionId,
            () => ({ active: t('apps.active'), idle: t('apps.idle'), finished: t('apps.finished') }),
          ),
        }), 'cua: Session panel activity')
      })
      scope.slots.inject('conversation.session.panel.activity.icon', () => scope.slots.register({
        name: 'conversation.session.panel.activity.icon',
        key: COMPUTER_USE_ACTIVITY_ID,
      }, CuaActivityIcon))
    })
  })
  const dispose = ctx.effect(function* () {
    yield transport.dispose
    yield ui.dispose
  }, 'cua-permissions.mount')
  try { await Promise.all([transport, ui]) } catch (error) { await dispose(); throw error }
  return dispose
}
