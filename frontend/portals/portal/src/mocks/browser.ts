import { setupWorker } from "msw/browser";
import { HttpNetworkFrame } from "msw/experimental";
import { portalHandlers } from "./handlers.ts";

export const worker = setupWorker(...portalHandlers);

export function startPortalMocks() {
  return worker.start({
    onUnhandledFrame({ frame, defaults }) {
      if (
        frame instanceof HttpNetworkFrame &&
        new URL(frame.data.request.url).pathname.startsWith("/api/eap/")
      ) {
        defaults.warn();
      }
    },
  });
}
