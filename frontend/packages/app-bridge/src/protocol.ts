import { z } from "zod";

export const BRIDGE_CHANNEL = "eap:app-bridge";
export const BRIDGE_VERSION = 1;

/** Reply payload of `app:ready`; only non-sensitive data crosses the frame boundary. */
export const appContextSchema = z.object({
  theme: z.string(),
  locale: z.string(),
  user: z.object({ id: z.string(), name: z.string() }).optional(),
});

/** Child → shell notifications. */
export const childEventSchemas = {
  "route:changed": z.object({ path: z.string(), title: z.string().optional() }),
  "tab:open": z.object({
    appId: z.string().min(1),
    path: z.string().optional(),
    title: z.string().optional(),
  }),
  "tab:close": z.object({ appId: z.string().min(1).optional() }),
  "tab:title": z.object({ title: z.string() }),
  "session:expired": z.object({}),
};

/** Child → shell requests that expect exactly one reply. */
export const childRequestSchemas = {
  "app:ready": { request: z.object({}), response: appContextSchema },
  confirm: {
    request: z.object({
      title: z.string(),
      message: z.string(),
      confirmText: z.string().optional(),
      cancelText: z.string().optional(),
      danger: z.boolean().optional(),
    }),
    response: z.object({ confirmed: z.boolean() }),
  },
};

/** Shell → child notifications. */
export const shellEventSchemas = {
  "theme:changed": z.object({ theme: z.string() }),
  "locale:changed": z.object({ locale: z.string() }),
  "route:navigate": z.object({ path: z.string() }),
  "app:refresh": z.object({}),
  "app:activated": z.object({}),
  "app:deactivated": z.object({}),
};

export const envelopeSchema = z.object({
  channel: z.literal(BRIDGE_CHANNEL),
  v: z.literal(BRIDGE_VERSION),
  id: z.string().min(1),
  appId: z.string().min(1),
  type: z.string().min(1),
  payload: z.unknown().optional(),
  replyTo: z.string().min(1).optional(),
  error: z.string().optional(),
});

export type AppContext = z.infer<typeof appContextSchema>;
export type Envelope = z.infer<typeof envelopeSchema>;

export type ChildEventType = keyof typeof childEventSchemas;
export type ChildEventPayload<K extends ChildEventType> = z.infer<(typeof childEventSchemas)[K]>;
export type ChildRequestType = keyof typeof childRequestSchemas;
export type ChildRequestPayload<K extends ChildRequestType> = z.infer<
  (typeof childRequestSchemas)[K]["request"]
>;
export type ChildResponsePayload<K extends ChildRequestType> = z.infer<
  (typeof childRequestSchemas)[K]["response"]
>;
export type ShellEventType = keyof typeof shellEventSchemas;
export type ShellEventPayload<K extends ShellEventType> = z.infer<(typeof shellEventSchemas)[K]>;

export function isChildEventType(type: string): type is ChildEventType {
  return Object.hasOwn(childEventSchemas, type);
}

export function isChildRequestType(type: string): type is ChildRequestType {
  return Object.hasOwn(childRequestSchemas, type);
}

export function isShellEventType(type: string): type is ShellEventType {
  return Object.hasOwn(shellEventSchemas, type);
}
