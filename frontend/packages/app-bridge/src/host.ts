import {
  childEventSchemas,
  childRequestSchemas,
  isChildEventType,
  isChildRequestType,
  shellEventSchemas,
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
  buildEnvelope,
  createIdFactory,
  isBridgeMessage,
  parseEnvelope,
  toErrorMessage,
  type BridgeListenerTarget,
  type BridgeMessageEvent,
  type BridgeTarget,
  type DropHandler,
} from "./transport.ts";

export interface MessageMeta {
  readonly appId: string;
}

type MaybePromise<T> = Promise<T> | T;

export type HostHandlers = {
  [K in ChildEventType]?: (payload: ChildEventPayload<K>, meta: MessageMeta) => void;
} & {
  [K in ChildRequestType]?: (
    payload: ChildRequestPayload<K>,
    meta: MessageMeta,
  ) => MaybePromise<ChildResponsePayload<K>>;
};

export interface HostBridgeOptions {
  /** The shell window. */
  self: BridgeListenerTarget;
  handlers: HostHandlers;
  onDrop?: DropHandler;
  /** Called when an event handler throws; one faulty handler never stops the listener. */
  onError?: (error: unknown, meta: MessageMeta & { type: string }) => void;
}

export interface AppRegistration {
  appId: string;
  /** Exact origin of the iframe document; also used as the `postMessage` target origin. */
  origin: string;
  /** `iframe.contentWindow`. */
  window: BridgeTarget;
}

export interface HostBridge {
  /** Accept messages from this frame; returns the matching unregister function. */
  register(registration: AppRegistration): () => void;
  post<K extends ShellEventType>(appId: string, type: K, payload: ShellEventPayload<K>): boolean;
  broadcast<K extends ShellEventType>(type: K, payload: ShellEventPayload<K>): void;
  dispose(): void;
}

export function createHostBridge(options: HostBridgeOptions): HostBridge {
  const { self, handlers, onDrop, onError } = options;
  const nextId = createIdFactory();
  const byAppId = new Map<string, AppRegistration>();
  const bySource = new Map<unknown, AppRegistration>();

  function unregister(registration: AppRegistration): void {
    if (byAppId.get(registration.appId) === registration) byAppId.delete(registration.appId);
    if (bySource.get(registration.window) === registration) bySource.delete(registration.window);
  }

  function reply(
    registration: AppRegistration,
    request: Envelope,
    result: { error: string } | { payload: unknown },
  ): void {
    registration.window.postMessage(
      buildEnvelope(nextId, {
        appId: registration.appId,
        type: request.type,
        replyTo: request.id,
        ...result,
      }),
      registration.origin,
    );
  }

  function handleRequest(
    registration: AppRegistration,
    envelope: Envelope,
    type: ChildRequestType,
    event: BridgeMessageEvent,
  ): void {
    const schema = childRequestSchemas[type];
    const payload = schema.request.safeParse(envelope.payload ?? {});
    if (!payload.success) {
      onDrop?.("invalid-payload", event);
      reply(registration, envelope, { error: "invalid payload" });
      return;
    }
    const handler = handlers[type] as
      | ((payload: unknown, meta: MessageMeta) => unknown)
      | undefined;
    void (async () => {
      try {
        if (handler === undefined) throw new Error(`no shell handler for "${type}"`);
        const result = await handler(payload.data, { appId: registration.appId });
        reply(registration, envelope, { payload: schema.response.parse(result) });
      } catch (error) {
        reply(registration, envelope, { error: toErrorMessage(error) });
      }
    })();
  }

  function handleEvent(
    registration: AppRegistration,
    envelope: Envelope,
    type: ChildEventType,
    event: BridgeMessageEvent,
  ): void {
    const payload = childEventSchemas[type].safeParse(envelope.payload ?? {});
    if (!payload.success) {
      onDrop?.("invalid-payload", event);
      return;
    }
    const handler = handlers[type] as ((payload: unknown, meta: MessageMeta) => void) | undefined;
    try {
      handler?.(payload.data, { appId: registration.appId });
    } catch (error) {
      onError?.(error, { appId: registration.appId, type });
    }
  }

  const listener = (event: BridgeMessageEvent): void => {
    if (!isBridgeMessage(event.data)) return;
    const registration = bySource.get(event.source);
    if (registration === undefined) return onDrop?.("unknown-source", event);
    if (event.origin !== registration.origin) return onDrop?.("origin-mismatch", event);
    const parsed = parseEnvelope(event.data);
    if (!parsed.ok) return onDrop?.(parsed.reason, event);
    const { envelope } = parsed;
    if (envelope.appId !== registration.appId) return onDrop?.("app-mismatch", event);
    if (envelope.replyTo !== undefined) return onDrop?.("unexpected-reply", event);
    if (isChildRequestType(envelope.type)) {
      handleRequest(registration, envelope, envelope.type, event);
    } else if (isChildEventType(envelope.type)) {
      handleEvent(registration, envelope, envelope.type, event);
    } else {
      onDrop?.("unknown-type", event);
    }
  };

  self.addEventListener("message", listener);

  function send(registration: AppRegistration, type: ShellEventType, payload: unknown): void {
    registration.window.postMessage(
      buildEnvelope(nextId, {
        appId: registration.appId,
        type,
        payload: shellEventSchemas[type].parse(payload),
      }),
      registration.origin,
    );
  }

  return {
    register(registration) {
      assertTargetOrigin(registration.origin, `origin of app "${registration.appId}"`);
      const previous = byAppId.get(registration.appId);
      if (previous !== undefined) unregister(previous);
      const entry = { ...registration };
      byAppId.set(entry.appId, entry);
      bySource.set(entry.window, entry);
      return () => unregister(entry);
    },
    post(appId, type, payload) {
      const registration = byAppId.get(appId);
      if (registration === undefined) return false;
      send(registration, type, payload);
      return true;
    },
    broadcast(type, payload) {
      for (const registration of byAppId.values()) send(registration, type, payload);
    },
    dispose() {
      self.removeEventListener("message", listener);
      byAppId.clear();
      bySource.clear();
    },
  };
}
