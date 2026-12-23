import {
  childEventSchemas,
  childRequestSchemas,
  isShellEventType,
  shellEventSchemas,
  type AppContext,
  type ChildEventPayload,
  type ChildEventType,
  type ChildRequestPayload,
  type ChildRequestType,
  type ChildResponsePayload,
  type Envelope,
  type ShellEventPayload,
  type ShellEventType,
} from "./protocol.ts";
import {
  assertTargetOrigin,
  BridgeRequestError,
  BridgeTimeoutError,
  buildEnvelope,
  createIdFactory,
  isBridgeMessage,
  parseEnvelope,
  type BridgeListenerTarget,
  type BridgeMessageEvent,
  type BridgeTarget,
  type DropHandler,
} from "./transport.ts";

export type ChildHandlers = {
  [K in ShellEventType]?: (payload: ShellEventPayload<K>) => void;
};

/** Local answers used when the page is opened directly instead of inside the shell. */
export interface StandaloneOptions {
  context: AppContext;
  confirm?: (payload: ChildRequestPayload<"confirm">) => Promise<boolean> | boolean;
}

export interface ChildBridgeOptions {
  appId: string;
  /** The child window. */
  self: BridgeListenerTarget;
  /** `window.parent`; `undefined` or `self` means the page runs standalone. */
  parent: BridgeTarget | undefined;
  /** Exact shell origin; also used as the `postMessage` target origin. */
  parentOrigin: string;
  handlers?: ChildHandlers;
  /** @default 10000 */
  timeoutMs?: number;
  standalone?: StandaloneOptions;
  onDrop?: DropHandler;
  onError?: (error: unknown, meta: { type: string }) => void;
}

export interface ChildBridge {
  readonly standalone: boolean;
  /** Handshake with the shell; resolves with the shared context. */
  ready(): Promise<AppContext>;
  send<K extends ChildEventType>(type: K, payload: ChildEventPayload<K>): void;
  request<K extends ChildRequestType>(
    type: K,
    payload: ChildRequestPayload<K>,
  ): Promise<ChildResponsePayload<K>>;
  dispose(): void;
}

interface PendingRequest {
  type: ChildRequestType;
  resolve(value: unknown): void;
  reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>;
}

export function createChildBridge(options: ChildBridgeOptions): ChildBridge {
  const { appId, self, parent, parentOrigin, handlers = {}, onDrop, onError } = options;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const shellTarget = parent === undefined || (parent as unknown) === self ? undefined : parent;
  const standalone = shellTarget === undefined;
  const nextId = createIdFactory();
  const pending = new Map<string, PendingRequest>();
  let disposed = false;

  if (!standalone) assertTargetOrigin(parentOrigin, "parentOrigin");

  function settleReply(
    event: BridgeMessageEvent,
    replyTo: string,
    type: string,
    envelope: Envelope,
  ): void {
    const entry = pending.get(replyTo);
    if (entry === undefined || entry.type !== type) {
      onDrop?.("unexpected-reply", event);
      return;
    }
    pending.delete(replyTo);
    clearTimeout(entry.timer);
    if (envelope.error !== undefined) {
      entry.reject(new BridgeRequestError(type, envelope.error));
      return;
    }
    const result = childRequestSchemas[entry.type].response.safeParse(envelope.payload);
    if (result.success) {
      entry.resolve(result.data);
    } else {
      onDrop?.("invalid-payload", event);
      entry.reject(new BridgeRequestError(type, "invalid reply payload"));
    }
  }

  const listener = (event: BridgeMessageEvent): void => {
    if (!isBridgeMessage(event.data)) return;
    if (event.source !== shellTarget) return onDrop?.("unknown-source", event);
    if (event.origin !== parentOrigin) return onDrop?.("origin-mismatch", event);
    const parsed = parseEnvelope(event.data);
    if (!parsed.ok) return onDrop?.(parsed.reason, event);
    const { envelope } = parsed;
    if (envelope.appId !== appId) return onDrop?.("app-mismatch", event);
    if (envelope.replyTo !== undefined) {
      settleReply(event, envelope.replyTo, envelope.type, envelope);
      return;
    }
    if (!isShellEventType(envelope.type)) return onDrop?.("unknown-type", event);
    const payload = shellEventSchemas[envelope.type].safeParse(envelope.payload ?? {});
    if (!payload.success) return onDrop?.("invalid-payload", event);
    const handler = handlers[envelope.type] as ((payload: unknown) => void) | undefined;
    try {
      handler?.(payload.data);
    } catch (error) {
      onError?.(error, { type: envelope.type });
    }
  };

  if (!standalone) self.addEventListener("message", listener);

  async function requestStandalone(type: ChildRequestType, payload: unknown): Promise<unknown> {
    const local = options.standalone;
    if (local === undefined)
      throw new BridgeRequestError(type, "no shell and no standalone fallback");
    if (type === "app:ready") return local.context;
    if (local.confirm === undefined) throw new BridgeRequestError(type, "no standalone confirm");
    return {
      confirmed: await local.confirm(childRequestSchemas.confirm.request.parse(payload)),
    };
  }

  function request<K extends ChildRequestType>(
    type: K,
    payload: ChildRequestPayload<K>,
  ): Promise<ChildResponsePayload<K>> {
    if (disposed) return Promise.reject(new BridgeRequestError(type, "app bridge disposed"));
    if (shellTarget === undefined) {
      return requestStandalone(type, payload) as Promise<ChildResponsePayload<K>>;
    }
    const envelope = buildEnvelope(nextId, {
      appId,
      type,
      payload: childRequestSchemas[type].request.parse(payload),
    });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(envelope.id);
        reject(new BridgeTimeoutError(type, timeoutMs));
      }, timeoutMs);
      pending.set(envelope.id, {
        type,
        resolve: resolve as (value: unknown) => void,
        reject,
        timer,
      });
      shellTarget.postMessage(envelope, parentOrigin);
    });
  }

  return {
    standalone,
    ready: () => request("app:ready", {}),
    send(type, payload) {
      if (disposed || shellTarget === undefined) return;
      shellTarget.postMessage(
        buildEnvelope(nextId, { appId, type, payload: childEventSchemas[type].parse(payload) }),
        parentOrigin,
      );
    },
    request,
    dispose() {
      if (disposed) return;
      disposed = true;
      if (!standalone) self.removeEventListener("message", listener);
      for (const [id, entry] of pending) {
        clearTimeout(entry.timer);
        entry.reject(new BridgeRequestError(entry.type, "app bridge disposed"));
        pending.delete(id);
      }
    },
  };
}
