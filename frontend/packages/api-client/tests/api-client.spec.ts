import { describe, expect, it, vi } from "vite-plus/test";
import { configureApiClient, createControlPlaneApiClient, getApiClient } from "../src/index.ts";

describe("@eap/api-client (openapi-fetch)", () => {
  it("executes typed GET and PUT requests via injected fetch", async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    const customFetch = vi.fn<typeof fetch>(async (input, init) => {
      const req = input instanceof Request ? input : null;
      const url = req ? req.url : String(input);
      const method = req ? req.method : (init?.method ?? "GET");
      const body = req ? await req.text() : init?.body ? String(init.body) : undefined;
      calls.push({ url, method, ...(body !== undefined ? { body } : {}) });

      if (method === "PUT") {
        return new Response(
          JSON.stringify({
            module: {
              id: "console",
              name: "业务控制台",
              version: "0.2.0",
              entry: "http://127.0.0.1:5181/remoteEntry.js?v=0.2.0",
              status: "active",
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({
          modules: [
            {
              id: "console",
              name: "业务控制台",
              version: "0.1.0",
              entry: "http://127.0.0.1:5181/remoteEntry.js",
              status: "active",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const client = configureApiClient({
      baseUrl: "http://127.0.0.1:8000",
      fetch: customFetch as unknown as typeof fetch,
    });
    expect(getApiClient()).toBe(client);

    const listRes = await client.GET("/api/eap/portal/modules");
    expect(listRes.data?.modules).toHaveLength(1);
    expect(listRes.data?.modules[0]?.id).toBe("console");

    const putRes = await createControlPlaneApiClient({
      baseUrl: "http://127.0.0.1:8000",
      fetch: customFetch as unknown as typeof fetch,
    }).PUT("/api/eap/portal/modules/{id}", {
      params: { path: { id: "console" } },
      body: { version: "0.2.0" },
    });
    expect(putRes.data?.module.version).toBe("0.2.0");
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET http://127.0.0.1:8000/api/eap/portal/modules",
      "PUT http://127.0.0.1:8000/api/eap/portal/modules/console",
    ]);
  });
});
