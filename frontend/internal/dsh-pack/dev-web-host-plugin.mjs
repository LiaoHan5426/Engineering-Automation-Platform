/**
 * Dev-only Cordis plugin exposing `/__dsh_dev_index__` so Vite `vp dev` can splice
 * Host `__DSH_BOOT__` injections without `apps/web/dist`.
 */
export const name = "dev-web-host-index";
export const inject = ["webServer", "connection"];

const STUB_HTML = "<!doctype html><html><head></head><body></body></html>";

export function apply(ctx) {
  const authorizeIndex = (request) => {
    let status = 401;
    let headers = new Headers();
    let body;
    return ctx.connection.authorizeIndex(request, {
      writeHead(nextStatus, nextHeaders) {
        status = nextStatus;
        headers = new Headers(nextHeaders);
      },
      end(text) {
        body = text;
      },
    })
      ? undefined
      : new Response(body, { status, headers });
  };

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: "exact",
        path: "/__dsh_dev_index__",
        resource: async (request, peer) => {
          request.signal.throwIfAborted();
          if (peer === undefined) {
            const refusal = authorizeIndex(request);
            if (refusal !== undefined) return refusal;
          }
          const html = ctx.webServer.renderIndex(STUB_HTML, peer ?? ctx.connection.browserPeer);
          return new Response(html, {
            status: 200,
            headers: { "content-type": "text/html; charset=utf-8" },
          });
        },
      }),
    "dev-web-host-index: /__dsh_dev_index__",
  );
}
