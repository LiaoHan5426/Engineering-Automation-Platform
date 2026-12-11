import "../env.d.ts";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import { h, nextTick, ref } from "vue";
import { Menu } from "../plugin/iconify/lucide";
import Button from "../ui/button/Button.vue";
import ButtonGroup from "../ui/button/ButtonGroup.vue";
describe("Button public behavior", () => {
  it("renders slot and emits a real click", async () => {
    const wrapper = mount(Button, { slots: { default: "保存" } });
    expect(wrapper.text()).toBe("保存");
    expect(wrapper.attributes("type")).toBe("button");
    await wrapper.trigger("click");
    expect(wrapper.emitted("click")).toHaveLength(1);
    wrapper.unmount();
  });
  it.each([{ disabled: true }, { loading: true }])(
    "blocks clicks when unavailable %o",
    async (props) => {
      const wrapper = mount(Button, { props });
      expect((wrapper.element as HTMLButtonElement).disabled).toBe(true);
      await wrapper.trigger("click");
      expect(wrapper.emitted("click")).toBeUndefined();
      wrapper.unmount();
    },
  );
  it("applies variant and size classes", () => {
    const wrapper = mount(Button, {
      props: { variant: "outline", size: "sm" },
      slots: { default: "取消" },
    });
    expect(wrapper.classes()).toContain("ui-button-outline");
    expect(wrapper.classes()).toContain("ui-button-size-sm");
    expect(wrapper.attributes("data-variant")).toBe("outline");
    wrapper.unmount();
  });
  it("keeps variant styles in the components layer so layered consumer overrides (quiet-button) can win the cascade", () => {
    // jsdom cannot compute the Vite SCSS cascade, so assert the layer contract
    // that the browser verification relies on: unlayered variant backgrounds
    // would beat every `@layer components` override in consuming apps.
    const scss = readFileSync("src/ui/button/_button.scss", "utf8");
    const layerAt = scss.indexOf("@layer components");
    expect(layerAt).toBeGreaterThanOrEqual(0);
    expect(scss.indexOf(".ui-button-default")).toBeGreaterThan(layerAt);
    expect(scss.indexOf(".ui-button-ghost")).toBeGreaterThan(layerAt);
  });
  it("renders its child as the root element with asChild (link pattern)", () => {
    const wrapper = mount(Button, {
      props: { variant: "link", asChild: true },
      slots: { default: '<a href="/files/1">下载</a>' },
    });
    const anchor = wrapper.get("a");
    expect(anchor.attributes("href")).toBe("/files/1");
    expect(anchor.classes()).toContain("ui-button-link");
    wrapper.unmount();
  });
  it("automatically manages aria-busy, aria-disabled, aria-pressed and aria-expanded", async () => {
    const loadingBtn = mount(Button, { props: { loading: true }, slots: { default: "提交" } });
    expect(loadingBtn.attributes("aria-busy")).toBe("true");
    expect(loadingBtn.attributes("aria-disabled")).toBeUndefined();
    loadingBtn.unmount();

    const disabledLink = mount(Button, {
      props: { as: "a", disabled: true },
      attrs: { href: "/files/1" },
      slots: { default: "下载" },
    });
    expect(disabledLink.attributes("aria-disabled")).toBe("true");
    expect(disabledLink.attributes("disabled")).toBeUndefined();
    expect(disabledLink.attributes("type")).toBeUndefined();
    disabledLink.unmount();

    const pressed = ref(false);
    const toggleBtn = mount({
      render: () =>
        h(Button, { pressed: pressed.value, expanded: true, "aria-label": "切换底栏" }, () => "⬓"),
    });
    expect(toggleBtn.attributes("aria-label")).toBe("切换底栏");
    expect(toggleBtn.attributes("aria-pressed")).toBe("false");
    expect(toggleBtn.attributes("aria-expanded")).toBe("true");
    expect(toggleBtn.attributes("data-state")).toBe("off");
    pressed.value = true;
    await nextTick();
    expect(toggleBtn.attributes("aria-pressed")).toBe("true");
    expect(toggleBtn.attributes("data-state")).toBe("on");
    toggleBtn.unmount();
  });
  it("derives aria-label from title for symbol/icon-only buttons without overriding text buttons", () => {
    const symbolBtn = mount(Button, {
      attrs: { title: "切换右侧工作区" },
      slots: { default: "◨" },
    });
    expect(symbolBtn.attributes("aria-label")).toBe("切换右侧工作区");
    symbolBtn.unmount();

    const textBtn = mount(Button, {
      attrs: { title: "查看或切换执行空间" },
      slots: { default: '<span aria-hidden="true">●</span><span>本机开发环境</span>' },
    });
    expect(textBtn.attributes("aria-label")).toBeUndefined();
    textBtn.unmount();

    const explicitBtn = mount(Button, {
      attrs: { title: "切换底栏 (任务轨迹与终端)", "aria-label": "切换底栏" },
      slots: { default: "⬓" },
    });
    expect(explicitBtn.attributes("aria-label")).toBe("切换底栏");
    explicitBtn.unmount();
  });
  it("supports icon-only and icon-with-text button forms via the icon prop", () => {
    const iconOnly = mount(Button, {
      props: { icon: Menu },
      attrs: { title: "菜单" },
    });
    expect(iconOnly.classes()).toContain("ui-button-size-icon");
    expect(iconOnly.attributes("data-size")).toBe("icon");
    expect(iconOnly.attributes("aria-label")).toBe("菜单");
    expect(iconOnly.get("svg").attributes("aria-hidden")).toBe("true");
    iconOnly.unmount();

    const iconWithText = mount(Button, {
      props: { icon: Menu },
      attrs: { title: "打开菜单" },
      slots: { default: "菜单" },
    });
    expect(iconWithText.classes()).toContain("ui-button-size-default");
    expect(iconWithText.attributes("aria-label")).toBeUndefined();
    expect(iconWithText.get("svg").attributes("aria-hidden")).toBe("true");
    iconWithText.unmount();
  });
  it("ButtonGroup sets role=group, aria-label, orientation and propagates variant/size", () => {
    const wrapper = mount({
      components: { Button, ButtonGroup },
      template: `
        <ButtonGroup label="布局面板切换" orientation="vertical" variant="outline" size="sm">
          <Button>左</Button>
          <Button variant="ghost">右</Button>
        </ButtonGroup>
      `,
    });
    expect(wrapper.attributes("role")).toBe("group");
    expect(wrapper.attributes("aria-label")).toBe("布局面板切换");
    expect(wrapper.attributes("aria-orientation")).toBe("vertical");
    const buttons = wrapper.findAllComponents(Button);
    expect(buttons[0].classes()).toContain("ui-button-outline");
    expect(buttons[0].classes()).toContain("ui-button-size-sm");
    expect(buttons[1].classes()).toContain("ui-button-ghost");
    expect(buttons[1].classes()).toContain("ui-button-size-sm");
    wrapper.unmount();
  });
});
