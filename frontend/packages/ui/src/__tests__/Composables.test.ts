import "../env.d.ts";
import { describe, expect, it, vi } from "vite-plus/test";
import { useMessage } from "../composables/useMessage";
import { useNotification } from "../composables/useNotification";
import { useToast } from "../composables/useToast";

const toastCalls: { method: string; args: unknown[] }[] = [];
function makeRecord(ret: number) {
  return (method: string) =>
    (...args: unknown[]) => {
      toastCalls.push({ method, args });
      return ret;
    };
}
vi.mock("vue-sonner", () => {
  const record = makeRecord(42);
  const toast = Object.assign(record("toast"), {
    success: record("success"),
    info: record("info"),
    warning: record("warning"),
    error: record("error"),
    dismiss: record("dismiss"),
  });
  return { toast, Toaster: {} };
});

describe("feedback composables", () => {
  it("useToast routes tones to Sonner with shared defaults", () => {
    toastCalls.length = 0;
    const api = useToast();
    expect(api.success("已保存")).toBe(42);
    expect(api.error("失败", { description: "详情" })).toBe(42);
    expect(toastCalls.map((c) => c.method)).toEqual(["success", "error"]);
    expect((toastCalls[0].args[1] as { duration: number }).duration).toBe(4000);
    api.dismiss(42);
    expect(toastCalls.at(-1)).toEqual({ method: "dismiss", args: [42] });
  });

  it("useNotification maps actions onto Sonner action/cancel", () => {
    toastCalls.length = 0;
    const onRetry = vi.fn<() => void>();
    const handle = useNotification().notify({
      title: "连接异常",
      body: "服务暂不可达",
      tone: "error",
      actions: [
        { label: "重新连接", onClick: onRetry },
        { label: "取消", onClick: vi.fn<() => void>() },
      ],
    });
    expect(handle.id).toBe(42);
    const call = toastCalls.find((c) => c.method === "error");
    const data = call?.args[1] as {
      description: string;
      duration: number;
      action: { label: string };
      cancel: { label: string };
    };
    expect(data.description).toBe("服务暂不可达");
    expect(data.duration).toBe(10_000);
    expect(data.action.label).toBe("重新连接");
    expect(data.cancel.label).toBe("取消");
    handle.dismiss();
    expect(toastCalls.at(-1)).toEqual({ method: "dismiss", args: [42] });
  });

  it("useMessage holds page-level inline state", () => {
    const api = useMessage();
    expect(api.message.value).toBeNull();
    const id = api.success("保存完成", "提示");
    expect(api.message.value).toMatchObject({ id, tone: "success", body: "保存完成" });
    api.clear(id + 999);
    expect(api.message.value).not.toBeNull();
    api.clear(id);
    expect(api.message.value).toBeNull();
  });
});
