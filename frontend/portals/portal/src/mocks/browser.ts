import { setupWorker } from "msw/browser";
import { portalHandlers } from "./handlers.ts";

export const worker = setupWorker(...portalHandlers);
