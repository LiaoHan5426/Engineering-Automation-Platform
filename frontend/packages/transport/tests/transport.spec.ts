import { describe, expect, it, vi } from "vite-plus/test";
import { ControlPlaneTransport } from "../src/index.ts";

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
