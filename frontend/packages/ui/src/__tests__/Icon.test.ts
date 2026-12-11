import "../env.d.ts";
import { nextTick } from "vue";
import { describe, expect, it } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import { Menu } from "../plugin/iconify/lucide";
import Icon from "../ui/icon/Icon.vue";
import "../plugin/iconify/custom";

describe("Icon", () => {
  it("renders a lucide component", () => {
    const wrapper = mount(Icon, { props: { icon: Menu } });
    expect(wrapper.get("svg").element.tagName).toBe("svg");
    wrapper.unmount();
  });

  it("renders a custom iconify name and falls back when empty", async () => {
    const wrapper = mount(Icon, { props: { icon: "eap:brand" } });
    await nextTick();
    expect(wrapper.get("svg").html()).toContain("m12 3");
    wrapper.unmount();
    const fallback = mount(Icon, { props: { fallback: true } });
    expect(fallback.get("svg").element.tagName).toBe("svg");
    fallback.unmount();
  });

  it("renders a remote image address", () => {
    const wrapper = mount(Icon, { props: { icon: "https://example.com/mark.svg" } });
    expect(wrapper.get("img").attributes("src")).toBe("https://example.com/mark.svg");
    wrapper.unmount();
  });
});
