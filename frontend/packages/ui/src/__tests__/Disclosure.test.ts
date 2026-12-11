import "../env.d.ts";
import { describe, expect, it } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import Disclosure from "../components/disclosure/Disclosure.vue";

describe("Disclosure (composed on Collapsible)", () => {
  it("renders the summary and body", () => {
    const wrapper = mount(Disclosure, {
      props: { summary: "会话绑定" },
      slots: { default: "绑定内容" },
    });
    expect(wrapper.text()).toContain("会话绑定");
    expect(wrapper.text()).toContain("绑定内容");
    wrapper.unmount();
  });

  it("reports the open state when the trigger is clicked", async () => {
    const wrapper = mount(Disclosure, {
      props: { summary: "详情" },
      slots: { default: "正文" },
    });
    await wrapper.get("button").trigger("click");
    expect(wrapper.emitted("toggle")?.[0]).toEqual([true]);
    expect(wrapper.emitted("update:open")?.[0]).toEqual([true]);
    wrapper.unmount();
  });

  it("forwards summary clicks", async () => {
    const wrapper = mount(Disclosure, { props: { summary: "更多" } });
    await wrapper.get("button").trigger("click");
    const event = wrapper.emitted("summaryClick")?.[0]?.[0] as MouseEvent;
    expect(event).toBeInstanceOf(MouseEvent);
    wrapper.unmount();
  });
});
