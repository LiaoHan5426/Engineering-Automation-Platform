import { http, HttpResponse } from "msw";
import type { PortalModuleRecord } from "@eap/api-client";

const moduleStore: PortalModuleRecord[] = [
  {
    id: "website",
    name: "产品介绍门户",
    version: "0.1.0",
    entry: import.meta.env.VITE_WEBSITE_REMOTE_URL || "http://127.0.0.1:5184/remoteEntry.js",
    status: "active",
  },
  {
    id: "workspace",
    name: "使用入口（对话 + 原型）",
    version: "0.1.0",
    entry: import.meta.env.VITE_WORKSPACE_REMOTE_URL || "http://127.0.0.1:5183/remoteEntry.js",
    status: "active",
  },
  {
    id: "console",
    name: "业务控制台",
    version: "0.1.0",
    entry: import.meta.env.VITE_CONSOLE_REMOTE_URL || "http://127.0.0.1:5181/remoteEntry.js",
    status: "active",
  },
  {
    id: "admin",
    name: "平台管理",
    version: "0.1.0",
    entry: import.meta.env.VITE_ADMIN_REMOTE_URL || "http://127.0.0.1:5182/remoteEntry.js",
    status: "active",
  },
];

export const portalHandlers = [
  http.get("/api/eap/portal/modules", () => {
    return HttpResponse.json({ modules: moduleStore });
  }),

  http.put("/api/eap/portal/modules/:id", async ({ params, request }) => {
    const id = String(params.id ?? "");
    const idx = moduleStore.findIndex((item) => item.id === id);
    if (idx === -1) {
      return HttpResponse.json({ error: `Unknown module: ${id}` }, { status: 404 });
    }
    const body = (await request.json()) as Partial<PortalModuleRecord>;
    const current = moduleStore[idx]!;
    const updated: PortalModuleRecord = {
      ...current,
      ...(typeof body.version === "string" && body.version.trim()
        ? { version: body.version.trim() }
        : {}),
      ...(typeof body.entry === "string" && body.entry.trim() ? { entry: body.entry.trim() } : {}),
      ...(body.status === "active" || body.status === "canary" ? { status: body.status } : {}),
    };
    moduleStore[idx] = updated;
    return HttpResponse.json({ module: updated });
  }),
];
