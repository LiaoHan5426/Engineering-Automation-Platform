import "../env.d.ts";
import { describe, expect, it } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import Badge from "../ui/badge/Badge.vue";

describe("Badge", () => {
  it("renders the status text", () => {
    const wrapper = mount(Badge, { props: { tone: "accent" }, slots: { default: "已完成" } });
    expect(wrapper.text()).toBe("已完成");
    expect(wrapper.classes()).toContain("badge-accent");
    wrapper.unmount();
  });

  it("renders the outline variant that replaces Tag", () => {
    const wrapper = mount(Badge, {
      props: { variant: "outline" },
      slots: { default: "草稿" },
    });
    expect(wrapper.text()).toBe("草稿");
    expect(wrapper.classes()).toContain("badge-outline");
    wrapper.unmount();
  });
});
