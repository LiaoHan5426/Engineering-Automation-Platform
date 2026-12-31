import { getApiClient, type PortalModuleRecord } from "@eap/api-client";

export interface ModuleUpdateDetail {
  id: string;
  entry: string;
  version: string;
  resolve: () => void;
  reject: (reason: unknown) => void;
}

export async function publishModule(
  draft: PortalModuleRecord,
  client = getApiClient(),
  target: EventTarget = window,
): Promise<PortalModuleRecord> {
  const { id, version, entry, status } = draft;
  if (!version.trim() || !entry.trim()) throw new Error("发布前请填写版本和入口地址。");
  const { response, data } = await client
    .PUT("/api/eap/portal/modules/{id}", {
      params: { path: { id } },
      body: { version: version.trim(), entry: entry.trim(), status },
    })
    .catch((cause: unknown) => {
      throw new Error("发布结果未知，请检查网络并刷新模块清单。", { cause });
    });
  const record = data?.module;
  if (
    !response.ok ||
    !record ||
    record.id !== id ||
    typeof record.name !== "string" ||
    typeof record.version !== "string" ||
    !record.version.trim() ||
    typeof record.entry !== "string" ||
    !record.entry.trim() ||
    (record.status !== "active" && record.status !== "canary")
  ) {
    throw new Error("控制面未确认发布，未触发基座切换。");
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("基座确认超时，请核对实际版本。")), 30_000);
      target.dispatchEvent(
        new CustomEvent<ModuleUpdateDetail>("eap:module-updated", {
          detail: {
            id,
            entry: record.entry,
            version: record.version,
            resolve,
            reject: (cause) => reject(new Error("控制面已发布，但基座切换失败。", { cause })),
          },
        }),
      );
    });
  } finally {
    clearTimeout(timer);
  }
  return record;
}
