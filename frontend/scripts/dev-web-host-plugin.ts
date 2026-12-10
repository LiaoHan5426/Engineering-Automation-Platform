/** Dev-only Cordis plugin exposing `/__dsh_dev_index__` so Vite `vp dev` can splice Host `__DSH_BOOT__` injections without `apps/web/dist`. */
import type { Context } from '@deepseek-ai/cordis'
import type { PeerScope } from '@deepseek-ai/dsh-client-connection'
import type {} from '@deepseek-ai/dsh-host-webserver'

/** Stable Cordis plugin name. */
export const name = 'dev-web-host-index'

/** Required service: the Host webserver. */
export const inject = ['webServer']

const STUB_HTML = '<!doctype html><html><head></head><body></body></html>'

/**
 * Register the authenticated `/__dsh_dev_index__` endpoint returning the Host's
 * rendered index injections for the admitted Peer.
 * @param ctx - plugin context carrying `webServer`.
 */
export function apply(ctx: Context): void {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/__dsh_dev_index__',
    auth: 'required',
    resource: async (request, peer) => {
      request.signal.throwIfAborted()
      const pagePeer = peer as PeerScope
      pagePeer.signal.throwIfAborted()
      const html = ctx.webServer.renderIndex(STUB_HTML, pagePeer)
      return new Response(html, {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })
    },
  }), 'dev-web-host-index: /__dsh_dev_index__')
}
