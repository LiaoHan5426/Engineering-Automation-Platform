/** The execution-host option over the generated `execHostOption` Remote. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation-vue/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer-vue/client'
import type {} from '@deepseek-ai/dsh-client-ui-session-panel-vue/client'
import type { TypertRemoteContribution } from '@deepseek-ai/dsh-typert-protocol'
import { AddRemoteWorkspace, type AddRemoteWorkspaceFace } from './AddRemoteWorkspace.tsx'
import { connectStream } from './host-connection.ts'
import { ExecHostList } from './hosts.ts'
import { ExecHostRow, ExecHostMark } from './ExecHostRow.tsx'
import { de, en, es, fr, ja, pt, ru, NS, zh } from './locales.ts'

/** Services the option needs before it registers. */
export const inject = ['remote', 'slots', 'locale']

function offerRemoteWorkspaces(ctx: Context, hosts: ExecHostList): void {
  const face: AddRemoteWorkspaceFace = {
    hooks: { execHosts: hosts.store },
    connect: connectStream((handle, signal) => ctx.remote.execHostOption.connect(handle, signal)),
    listDirectories: (handle, path, signal) => ctx.remote.execHostOption.listDirectories(handle, path, signal),
    createWorkspace: (handle, path) => ctx.remote.execHostOption.createWorkspace(handle, path),
  }
  ctx.effect(() => {
    let withdraw: (() => void) | undefined
    const reconcile = () => {
      if (hosts.store.getSnapshot().length === 0) {
        withdraw?.()
        withdraw = undefined
      } else {
        withdraw ??= ctx.slots.inject('sidebar.workspaces.header.action', () => ctx.slots.register({
          name: 'sidebar.workspaces.header.action', id: 'exec-host.add', locale: NS, inject: () => face,
        }, AddRemoteWorkspace))
      }
    }
    const unsubscribe = hosts.store.subscribe(reconcile)
    reconcile()
    return () => { unsubscribe(); withdraw?.() }
  }, 'execHost: remote workspaces')
}
/** The row's id in the Session panel's Environment section. */
const ROW_ID = 'exec-host.execution'

/**
 * Share the execution-host list across the sidebar, workspace control and session panel.
 * @param ctx - the browser plugin context, whose `remote:execHostOption` namespace is mounted.
 */
function registerUi(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'execHost: dictionaries')
  const hosts = new ExecHostList(ctx)
  ctx.effect(() => () => hosts.dispose(), 'execHost: host list')
  offerRemoteWorkspaces(ctx, hosts)
  ctx.slots.inject('conversation.hero.workspace.mark', () => ctx.slots.register({
    name: 'conversation.hero.workspace.mark', id: 'exec-host.host', locale: NS, inject: () => hosts.face,
  }, ExecHostMark))
  // After the working folder row (0) and before the checkout rows (20): where the folder's tool calls run.
  ctx.slots.inject('conversation.session.panel.environment.row', () => ctx.slots.register({
    name: 'conversation.session.panel.environment.row',
    id: ROW_ID,
    order: 10,
    locale: NS,
    inject: () => hosts.face,
  }, ExecHostRow))
}

/**
 * Mount the browser option and its Remote, withdrawing the option before the Remote.
 * @param ctx - Client runtime owning the Remote, dictionaries, and slot.
 * @param contribution - generated execution-host Remote definitions.
 * @returns disposer joining the option's withdrawal and the Remote's withdrawal.
 */
export async function mountExecHost(ctx: Context, contribution: TypertRemoteContribution): Promise<() => Promise<void>> {
  const unmountRemote = await ctx.remote.$mount(contribution)
  const ui = ctx.inject(['remote:execHostOption', 'slots', 'locale'], registerUi)
  try {
    await ui
  } catch (error) {
    await ui.dispose()
    await unmountRemote()
    throw error
  }
  return async () => {
    await ui.dispose()
    await unmountRemote()
  }
}
