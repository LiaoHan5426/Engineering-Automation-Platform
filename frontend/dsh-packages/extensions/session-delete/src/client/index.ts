/** Browser plugin registering the permanent Session delete context menu action and confirmation modal. */

import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-context-menu-vue/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout-vue/client'
import { IconTrashOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer-vue/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace-vue/client'
import { SessionDeleteController } from './controller.ts'
import { DeleteSessionDialog } from './DeleteSessionDialog.ts'
import { en, NS, zh, type SessionDeleteKey } from './locales.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    'session-delete': SessionDeleteKey
  }
}

export {
  SessionDeleteController,
  type DeleteSessionTarget,
  type SessionDeleteState,
} from './controller.ts'

export const inject = ['slots', 'locale', 'contextMenus']

/** Register the delete menu item via `ctx.contextMenus` and its confirmation dialog without modifying ui-workspace. */
export function apply(ctx: ClientContext): void {
  const controller = new SessionDeleteController()
  ctx.effect(() => () => { controller.dispose() }, 'session-delete: controller lifecycle')
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'session-delete: dictionaries')
  const t = ctx.locale.bind(NS)

  ctx.slots.inject('contextMenu.icon', () =>
    ctx.slots.register(
      { name: 'contextMenu.icon', key: 'session-delete.trash' },
      IconTrashOutlineRegular,
    ),
  )

  ctx.effect(
    () =>
      ctx.contextMenus.register({
        id: 'session-delete.delete',
        target: 'session',
        order: 700,
        observe: () => [controller.store, ctx.locale],
        resolve: ({ sessionId, displayTitle }) => [
          {
            id: 'delete',
            label: t('menu.delete'),
            icon: { key: 'session-delete.trash' },
            danger: true,
            afterContent: true,
            disabled: controller.store.getSnapshot().deleting,
            run: () => {
              controller.request({ sessionId, displayTitle })
            },
          },
        ],
      }),
    'session-delete: context menu action',
  )

  ctx.slots.inject('shell.overlay', () =>
    ctx.slots.register(
      {
        name: 'shell.overlay',
        id: 'session-delete.dialog',
        locale: NS,
        inject: () => ({
          store: controller.store,
          onCancel: () => { controller.cancel() },
          onConfirm: () => controller.confirm(),
          t,
        }),
      },
      DeleteSessionDialog,
    ),
  )
}
