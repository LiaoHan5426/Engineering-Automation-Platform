import { describe, expect, it, vi } from "vite-plus/test";
import {
  ControlPlaneTransport,
  createHttpClient,
  createHttpFetch,
  type HttpTransportError,
} from "../src/index.ts";

describe("ControlPlaneTransport", () => {
  it("translates local AbortSignal into an explicit RpcCancelRequest", async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    const fetchMock = vi.fn<typeof fetch>(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const controller = new AbortController();
    controller.abort();

    const transport = new ControlPlaneTransport({
      baseUrl: "http://127.0.0.1:8000",
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    const res = await transport.request(
      "/api/control/handoff/start",
      { requestId: "req-1", method: "handoff/start" },
      { signal: controller.signal, cancelKind: "turn_cancel" },
    );

    expect(res.ok).toBe(false);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("http://127.0.0.1:8000/api/control/rpc/cancel");
    expect(calls[0]?.body).toEqual({
      requestId: "req-1",
      kind: "turn_cancel",
      reason: "already_aborted",
    });
  });

  it("deduplicates EventEnvelope by eventId and tracks resume sequence", () => {
    const transport = new ControlPlaneTransport({ baseUrl: "http://127.0.0.1:8000" });
    expect(
      transport.acceptEvent({
        eventId: "ev-1",
        sequence: 5,
        category: "session_persisted",
        sessionId: "s-1",
        payload: {},
      }),
    ).toBe(true);
    expect(
      transport.acceptEvent({
        eventId: "ev-1",
        sequence: 5,
        category: "session_persisted",
        sessionId: "s-1",
        payload: {},
      }),
    ).toBe(false);
    expect(transport.getResumeSequence()).toBe(5);
  });
});

describe("HTTP transport (createHttpFetch & createHttpClient)", () => {
  it("injects Bearer token and triggers onUnauthorized/onError on 401", async () => {
    const seenHeaders: Array<string | null> = [];
    const onUnauthorized = vi.fn<() => void>();
    const onError = vi.fn<(err: HttpTransportError) => void>();

    const fetchImpl = vi.fn<typeof fetch>(async (_input, init) => {
      const headers = new Headers(init?.headers);
      seenHeaders.push(headers.get("authorization"));
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        statusText: "Unauthorized",
      });
    });

    const httpFetch = createHttpFetch({
      getToken: () => "demo-user",
      onUnauthorized,
      onError,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const res = await httpFetch("http://127.0.0.1:8000/api/eap/portal/modules");
    expect(res.status).toBe(401);
    expect(seenHeaders).toEqual(["Bearer demo-user"]);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ status: 401, message: "Unauthorized" }),
    );
  });

  it("creates a typed ofetch instance", () => {
    const client = createHttpClient({ baseUrl: "http://127.0.0.1:8000", retry: 1 });
    expect(typeof client).toBe("function");
    expect(typeof client.raw).toBe("function");
  });
});
