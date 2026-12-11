import "../env.d.ts";
import { describe, expect, it } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import { resolveDecorativeAria, resolveFormControlAria, resolveInteractiveAria } from "../lib/aria";
import { Menu } from "../plugin/iconify/lucide";
import BreadcrumbLink from "../ui/breadcrumb/BreadcrumbLink.vue";
import Icon from "../ui/icon/Icon.vue";
import Input from "../ui/input/Input.vue";
import Textarea from "../ui/textarea/Textarea.vue";

describe("aria helpers", () => {
  it("resolves interactive ARIA attributes without overriding caller attributes", () => {
    expect(
      resolveInteractiveAria({
        disabled: true,
        loading: true,
        nativeDisabled: false,
        pressed: true,
      }),
    ).toEqual({
      "aria-busy": true,
      "aria-disabled": true,
      "aria-pressed": true,
    });

    expect(
      resolveInteractiveAria(
        { disabled: true, loading: true, nativeDisabled: true, pressed: false },
        { "aria-pressed": "mixed" },
      ),
    ).toEqual({
      "aria-busy": true,
    });
  });

  it("resolves form control and decorative ARIA attributes", () => {
    expect(
      resolveFormControlAria({
        invalid: true,
        required: true,
        readonly: true,
        describedBy: "err-1",
      }),
    ).toEqual({
      "aria-invalid": true,
      "aria-required": true,
      "aria-readonly": true,
      "aria-describedby": "err-1",
    });

    expect(resolveDecorativeAria()).toEqual({ "aria-hidden": true });
    expect(resolveDecorativeAria({ "aria-label": "刷新" })).toEqual({});
    expect(resolveDecorativeAria({ role: "img" })).toEqual({});
  });
});

describe("basic components automatic ARIA support", () => {
  it("Input and Textarea map invalid, required, readonly, and describedBy", () => {
    const input = mount(Input, {
      props: { invalid: true, required: true, readonly: true, describedBy: "hint-1" },
    });
    expect(input.attributes("aria-invalid")).toBe("true");
    expect(input.attributes("aria-required")).toBe("true");
    expect(input.attributes("aria-readonly")).toBe("true");
    expect(input.attributes("aria-describedby")).toBe("hint-1");
    input.unmount();

    const textarea = mount(Textarea, {
      props: { invalid: true, required: true, describedBy: "hint-2" },
    });
    expect(textarea.attributes("aria-invalid")).toBe("true");
    expect(textarea.attributes("aria-required")).toBe("true");
    expect(textarea.attributes("aria-describedby")).toBe("hint-2");
    textarea.unmount();
  });

  it("Icon defaults to aria-hidden unless labeled", () => {
    const decorative = mount(Icon, { props: { icon: Menu } });
    expect(decorative.get("svg").attributes("aria-hidden")).toBe("true");
    decorative.unmount();

    const labeled = mount(Icon, { props: { icon: Menu }, attrs: { "aria-label": "菜单" } });
    expect(labeled.get("svg").attributes("aria-hidden")).toBeUndefined();
    expect(labeled.get("svg").attributes("aria-label")).toBe("菜单");
    labeled.unmount();
  });

  it("BreadcrumbLink maps disabled and current to aria-disabled and aria-current", () => {
    const wrapper = mount(BreadcrumbLink, {
      props: { disabled: true, current: "page" },
      attrs: { href: "/docs" },
      slots: { default: "文档" },
    });
    expect(wrapper.attributes("aria-disabled")).toBe("true");
    expect(wrapper.attributes("aria-current")).toBe("page");
    wrapper.unmount();
  });
});
