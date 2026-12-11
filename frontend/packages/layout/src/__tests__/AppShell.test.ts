import "../env.d.ts";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { defineComponent, h, nextTick } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import AppShell from "../AppShell.vue";

function drawer() {
  return document.body.querySelector<HTMLElement>('[role="dialog"]');
}

function setWindowWidth(value: number) {
  Object.defineProperty(window, "innerWidth", {
    value,
    configurable: true,
    writable: true,
  });
}

describe("AppShell public slots", () => {
  it("keeps Tab inside the mobile navigation drawer (focus trap from reka)", async () => {
    const width = window.innerWidth;
    setWindowWidth(375);
    const wrapper = mount(AppShell, {
      attachTo: document.body,
      props: { title: "Navigation" },
      slots: {
        navigation:
          '<button id="middle">Middle</button><button id="last">Last</button><button disabled>Disabled</button>',
      },
    });
    try {
      await flushPromises();
      await wrapper.get<HTMLButtonElement>("header button").trigger("click");
      await flushPromises();
      const dialog = drawer();
      expect(dialog).not.toBeNull();
      const controls = Array.from(dialog!.querySelectorAll<HTMLElement>("button:not(:disabled)"));
      const first = controls[0];
      const last = controls[controls.length - 1];
      last.focus();
      const event = new KeyboardEvent("keydown", {
        key: "Tab",
        bubbles: true,
        cancelable: true,
      });
      last.dispatchEvent(event);
      await flushPromises();
      expect(dialog!.contains(document.activeElement)).toBe(true);
      expect(document.activeElement).toBe(first);
    } finally {
      wrapper.unmount();
      setWindowWidth(width);
    }
  });
  it("opens mobile navigation, restores focus on dismiss and closes on selection and desktop resize", async () => {
    const initialWidth = window.innerWidth;
    setWindowWidth(720);
    const wrapper = mount(AppShell, {
      attachTo: document.body,
      props: { title: "工作空间" },
      slots: { navigation: "<button>工作台</button><span>说明</span>", default: "正文" },
    });
    await nextTick();
    const trigger = wrapper.get<HTMLButtonElement>("header button");
    await trigger.trigger("click");
    await flushPromises();
    expect(drawer()).not.toBeNull();
    expect(trigger.attributes("aria-expanded")).toBe("true");
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    );
    await flushPromises();
    expect(drawer()).toBeNull();
    expect(document.activeElement).toBe(trigger.element);
    await trigger.trigger("click");
    await flushPromises();
    drawer()
      ?.querySelector("span")
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flushPromises();
    expect(drawer()).not.toBeNull();
    const navButton = Array.from(drawer()!.querySelectorAll("button")).find(
      (b) => b.textContent === "工作台",
    );
    navButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flushPromises();
    expect(drawer()).toBeNull();
    await trigger.trigger("click");
    await flushPromises();
    const closeButton = Array.from(drawer()!.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("关闭导航"),
    );
    closeButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flushPromises();
    expect(drawer()).toBeNull();
    await trigger.trigger("click");
    await flushPromises();
    expect(drawer()).not.toBeNull();
    setWindowWidth(1440);
    window.dispatchEvent(new Event("resize"));
    await flushPromises();
    expect(drawer()).toBeNull();
    expect(wrapper.get("aside").text()).toContain("工作台");
    wrapper.unmount();
    setWindowWidth(initialWidth);
  });
  it("omits optional regions without reserving navigation space", () => {
    const wrapper = mount(AppShell, { props: { title: "工作空间" }, slots: { default: "正文" } });
    expect(wrapper.find("aside").exists()).toBe(false);
    expect(wrapper.find(".shell-context").exists()).toBe(false);
    expect(wrapper.find("footer").exists()).toBe(false);
    expect(wrapper.classes()).not.toContain("shell-with-navigation");
    expect(wrapper.get("main").text()).toBe("正文");
    wrapper.unmount();
  });
  it("places navigation outside main and project context inside main", () => {
    const wrapper = mount(AppShell, {
      props: { title: "工作空间" },
      slots: { navigation: "主导航", context: "当前项目", default: "正文", footer: "状态" },
    });
    expect(wrapper.classes()).toContain("shell-with-navigation");
    expect(wrapper.get("aside").text()).toBe("主导航");
    expect(wrapper.get("main .shell-context").text()).toContain("当前项目");
    expect(wrapper.get("main").text()).not.toContain("主导航");
    expect(wrapper.get("main footer").text()).toBe("状态");
    wrapper.unmount();
  });
  it("renders title and all extension surfaces", () => {
    const wrapper = mount(AppShell, {
      props: { title: "工作空间" },
      slots: { default: "内容", actions: "操作", footer: "状态" },
    });
    expect(wrapper.get("h1").text()).toBe("工作空间");
    expect(wrapper.get("header").text()).toContain("操作");
    expect(wrapper.get("main").text()).toContain("内容");
    expect(wrapper.get("footer").text()).toBe("状态");
    wrapper.unmount();
  });

  it("keeps header-context in the desktop header between brand and actions", () => {
    const initialWidth = window.innerWidth;
    setWindowWidth(1440);
    const wrapper = mount(AppShell, {
      props: { title: "工作空间" },
      slots: {
        navigation: "<button>工作台</button>",
        "header-context": '<button class="space-pill">本机开发环境</button>',
        actions: "<button>刷新</button>",
        default: "正文",
      },
    });
    try {
      const context = wrapper.get("header .shell-header-context");
      expect(context.text()).toContain("本机开发环境");
      expect(wrapper.find(".shell-drawer-context").exists()).toBe(false);
      const headerHtml = wrapper.get("header").html();
      expect(headerHtml.indexOf("工作空间")).toBeLessThan(headerHtml.indexOf("本机开发环境"));
      expect(headerHtml.indexOf("本机开发环境")).toBeLessThan(headerHtml.indexOf("刷新"));
    } finally {
      wrapper.unmount();
      setWindowWidth(initialWidth);
    }
  });

  it("moves header-context into the mobile navigation drawer", async () => {
    const initialWidth = window.innerWidth;
    setWindowWidth(375);
    const wrapper = mount(AppShell, {
      attachTo: document.body,
      props: { title: "工作空间" },
      slots: {
        navigation: "<button>工作台</button>",
        "header-context": '<button class="space-pill">离线本地模式</button>',
        default: "正文",
      },
    });
    try {
      await flushPromises();
      expect(wrapper.find("header .shell-header-context").exists()).toBe(false);
      await wrapper.get<HTMLButtonElement>("header button").trigger("click");
      await flushPromises();
      expect(drawer()?.querySelector(".shell-drawer-context")?.textContent).toContain(
        "离线本地模式",
      );
    } finally {
      wrapper.unmount();
      setWindowWidth(initialWidth);
    }
  });
  it("renders the default brand mark and accepts an injected brand icon", () => {
    const custom = defineComponent({ render: () => h("svg", { "data-testid": "custom-brand" }) });
    const injected = mount(AppShell, { props: { title: "工作空间", brandIcon: custom } });
    expect(injected.get(".shell-brand-mark svg").attributes("data-testid")).toBe("custom-brand");
    injected.unmount();

    const fallback = mount(AppShell, { props: { title: "工作空间" } });
    expect(fallback.find(".shell-brand-mark svg").exists()).toBe(true);
    fallback.unmount();
  });

  it("lets the brand slot replace the default mark and title", () => {
    const wrapper = mount(AppShell, {
      props: { title: "工作空间" },
      slots: { brand: '<span class="own-brand">自有品牌</span>' },
    });
    expect(wrapper.get(".own-brand").text()).toBe("自有品牌");
    expect(wrapper.find(".shell-brand").exists()).toBe(false);
    expect(wrapper.find("h1").exists()).toBe(false);
    wrapper.unmount();
  });

  it("reserves the scrollbar gutter only where content can actually scroll", () => {
    // jsdom cannot compute scrollbar gutters; assert the stylesheet contract
    // the browser measurement relies on. Flush mode is overflow:hidden, so a
    // stable gutter there is a permanent ~10px blank strip that stops the
    // workbench's right sidebar short of the window edge.
    const source = readFileSync("src/AppShell.vue", "utf8");
    expect(source).toMatch(
      /\.shell-content\.shell-content-flush\s*\{[^}]*scrollbar-gutter:\s*auto/,
    );
    expect(source).not.toMatch(
      /\.shell-content\.shell-content-flush\s*\{[^}]*scrollbar-gutter:\s*stable/,
    );
    // Scrollable shell content keeps the stable gutter against layout shift.
    expect(source).toMatch(/\.shell-content\s*\{[^}]*scrollbar-gutter:\s*stable/);
  });
});
