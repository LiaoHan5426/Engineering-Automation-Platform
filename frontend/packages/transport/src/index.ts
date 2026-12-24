import type {
  CancelKind,
  EventEnvelope,
  RpcCancelRequest,
  RpcRequest,
  RpcResult,
} from "@eap/api-client";

export {
  createHttpClient,
  createHttpFetch,
  type HttpTransportError,
  type HttpTransportOptions,
} from "./http.ts";

export interface TransportOptions {
  readonly baseUrl: string;
  readonly fetchImpl?: typeof fetch;
}

export class ControlPlaneTransport {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly seenEventIds = new Set<string>();
  private lastSequence = 0;

  constructor(options: TransportOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  /** Send a JSON request and translate local AbortSignal into an explicit RpcCancelRequest. */
  async request<T>(
    path: string,
    rpc: RpcRequest,
    options?: { signal?: AbortSignal; cancelKind?: CancelKind },
  ): Promise<RpcResult<T>> {
    const signal = options?.signal;
    const cancelKind: CancelKind = options?.cancelKind ?? "request_cancel";
    let abortListener: (() => void) | undefined;

    if (signal !== undefined) {
      if (signal.aborted) {
        await this.sendCancel({
          requestId: rpc.requestId,
          kind: cancelKind,
          reason: "already_aborted",
        });
        return {
          ok: false,
          error: { code: "ABORTED", message: "Request aborted before dispatch" },
        };
      }
      abortListener = () => {
        void this.sendCancel({
          requestId: rpc.requestId,
          kind: cancelKind,
          reason: "client_abort",
        });
      };
      signal.addEventListener("abort", abortListener, { once: true });
    }

    try {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(rpc),
        ...(signal !== undefined ? { signal } : {}),
      });
      if (!response.ok) {
        return {
          ok: false,
          error: { code: `HTTP_${response.status}`, message: response.statusText },
        };
      }
      const value = (await response.json()) as T;
      return { ok: true, value };
    } catch (error) {
      return {
        ok: false,
        error: {
          code: signal?.aborted ? "ABORTED" : "TRANSPORT_ERROR",
          message: error instanceof Error ? error.message : String(error),
        },
      };
    } finally {
      if (signal !== undefined && abortListener !== undefined) {
        signal.removeEventListener("abort", abortListener);
      }
    }
  }

  async sendCancel(cancel: RpcCancelRequest): Promise<void> {
    try {
      await this.fetchImpl(`${this.baseUrl}/api/control/rpc/cancel`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(cancel),
      });
    } catch {
      // Best-effort cancel notification; server-side deadline handles unreachable cases.
    }
  }

  /** Idempotently accept an EventEnvelope by eventId and advance the resume cursor. */
  acceptEvent(envelope: EventEnvelope): boolean {
    if (this.seenEventIds.has(envelope.eventId)) return false;
    this.seenEventIds.add(envelope.eventId);
    if (envelope.sequence > this.lastSequence) {
      this.lastSequence = envelope.sequence;
    }
    return true;
  }

  getResumeSequence(): number {
    return this.lastSequence;
  }
}
