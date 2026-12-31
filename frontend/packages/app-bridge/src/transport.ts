import { BRIDGE_CHANNEL, BRIDGE_VERSION, envelopeSchema, type Envelope } from "./protocol.ts";

/** The subset of `MessageEvent` the bridge reads. */
export interface BridgeMessageEvent {
  readonly data: unknown;
  readonly origin: string;
  readonly source: unknown;
}

/** Something messages can be posted to: `iframe.contentWindow` or `window.parent`. */
export interface BridgeTarget {
  postMessage(message: unknown, targetOrigin: string): void;
}

/** The window whose `message` events the bridge listens to. */
export interface BridgeListenerTarget {
  addEventListener(type: "message", listener: (event: BridgeMessageEvent) => void): void;
  removeEventListener(type: "message", listener: (event: BridgeMessageEvent) => void): void;
}

export type DropReason =
  | "app-mismatch"
  | "invalid-payload"
  | "malformed"
  | "origin-mismatch"
  | "unexpected-reply"
  | "unknown-source"
  | "unknown-type"
  | "version";

export type DropHandler = (reason: DropReason, event: BridgeMessageEvent) => void;

export class BridgeTimeoutError extends Error {
  override readonly name = "BridgeTimeoutError";
  readonly type: string;

  constructor(type: string, timeoutMs: number) {
    super(`app bridge request "${type}" timed out after ${timeoutMs}ms`);
    this.type = type;
  }
}

export class BridgeRequestError extends Error {
  override readonly name = "BridgeRequestError";
  readonly type: string;

  constructor(type: string, message: string) {
    super(`app bridge request "${type}" failed: ${message}`);
    this.type = type;
  }
}

/** True for any message claiming to be bridge traffic; other `postMessage` users are ignored. */
export function isBridgeMessage(data: unknown): boolean {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { channel?: unknown }).channel === BRIDGE_CHANNEL
  );
}

export function parseEnvelope(
  data: unknown,
): { ok: true; envelope: Envelope } | { ok: false; reason: "malformed" | "version" } {
  if ((data as { v?: unknown }).v !== BRIDGE_VERSION) return { ok: false, reason: "version" };
  const result = envelopeSchema.safeParse(data);
  return result.success ? { ok: true, envelope: result.data } : { ok: false, reason: "malformed" };
}

export function assertTargetOrigin(origin: string, label: string): void {
  if (origin === "" || origin === "*") {
    throw new Error(`${label} must be an explicit origin, received "${origin}"`);
  }
}

export function createIdFactory(): () => string {
  const prefix = Math.random().toString(36).slice(2, 10);
  let sequence = 0;
  return () => `${prefix}-${++sequence}`;
}

export function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function buildEnvelope(
  nextId: () => string,
  fields: Omit<Envelope, "channel" | "id" | "v">,
): Envelope {
  return { channel: BRIDGE_CHANNEL, v: BRIDGE_VERSION, id: nextId(), ...fields };
}
