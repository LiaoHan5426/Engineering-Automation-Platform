import "../env.d.ts";
import { describe, expect, it, vi } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import Alert from "../ui/alert/Alert.vue";
import Badge from "../ui/badge/Badge.vue";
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
  const record = makeRecord(7);
  const toast = Object.assign(record("toast"), {
    success: record("success"),
    info: record("info"),
    warning: record("warning"),
    error: record("error"),
    dismiss: record("dismiss"),
  });
  return { toast, Toaster: {} };
});

describe("feedback branch coverage", () => {
  it("useToast covers every tone and bare dismiss", () => {
    toastCalls.length = 0;
    const api = useToast();
    api.info("i");
    api.warning("w");
    api.neutral("n");
    api.show("success", "s", { id: "x", duration: 10 });
    api.dismiss();
    expect(toastCalls.map((c) => c.method)).toEqual([
      "info",
      "warning",
      "toast",
      "success",
      "dismiss",
    ]);
  });

  it("useNotification covers tones without actions", () => {
    toastCalls.length = 0;
    const api = useNotification();
    api.notify({ title: "ok", tone: "success" });
    api.notify({ title: "warn", tone: "warning", duration: 5 });
    api.notify({ title: "info", tone: "info" });
    api.notify({ title: "plain" });
    api.dismiss();
    expect(toastCalls.map((c) => c.method)).toEqual([
      "success",
      "warning",
      "info",
      "toast",
      "dismiss",
    ]);
  });

  it("useMessage covers tones and bare clear", () => {
    const api = useMessage();
    api.info("一");
    expect(api.message.value?.tone).toBe("info");
    api.warning("二");
    expect(api.message.value?.body).toBe("二");
    api.error("三");
    expect(api.message.value?.tone).toBe("error");
    api.clear();
    expect(api.message.value).toBeNull();
  });

  it("Alert resolves variants and Badge resolves tones", () => {
    for (const [props, expected] of [
      [{ variant: "success" }, "success"],
      [{ tone: "success" }, "success"],
      [{ tone: "warning" }, "warning"],
      [{ tone: "info" }, "info"],
      [{ tone: "neutral" }, "default"],
      [{}, "default"],
    ] as const) {
      const wrapper = mount(Alert, { props: { ...props }, slots: { default: "x" } });
      expect(wrapper.attributes("data-variant")).toBe(expected);
      wrapper.unmount();
    }
    for (const tone of ["neutral", "success", "warning", "danger", "info", "accent"] as const) {
      const wrapper = mount(Badge, {
        props: { tone, dot: true },
        slots: { default: "状态" },
      });
      expect(wrapper.text()).toBe("状态");
      wrapper.unmount();
    }
    const explicit = mount(Badge, {
      props: { variant: "secondary", tone: "danger" },
      slots: { default: "状态" },
    });
    expect(explicit.classes()).toContain("badge-neutral");
    explicit.unmount();
  });
});
