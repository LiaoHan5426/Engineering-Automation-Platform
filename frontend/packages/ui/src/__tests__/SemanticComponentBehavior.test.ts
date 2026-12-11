import "../env.d.ts";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { flushPromises, mount } from "@vue/test-utils";
import { nextTick, ref } from "vue";
import { highlightCode } from "../lib/highlight";
import CodeBlock from "../ai-element/code-block/CodeBlock.vue";
import WebPreview from "../ai-element/web-preview/WebPreview.vue";
import Switch from "../ui/switch/Switch.vue";
import MessageBoxModal from "../ui/message-box/MessageBoxModal.vue";
import Input from "../ui/input/Input.vue";
import Button from "../ui/button/Button.vue";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("semantic-color consumers keep their public behavior", () => {
  it.each([
    ["<!-- a -->", "comment"],
    ["// a", "comment"],
    ["/* a */", "comment"],
    ['"a"', "string"],
    ["'a'", "string"],
    ["`a`", "string"],
    ["<Button", "tag"],
    ["</Button", "tag"],
    [" title=", "attr"],
    [":value", "dir"],
    ["@click", "dir"],
    ["#default", "dir"],
    ["v-if", "dir"],
    ["42.5", "number"],
    ["const", "keyword"],
  ])("highlights %s with its semantic token class", (code, kind) => {
    expect(highlightCode(code)).toContain(`class="hl-${kind}"`);
  });

  it("escapes unhighlighted HTML and preserves plain text and empty snippets", () => {
    expect(highlightCode("& > ? <")).toBe("&amp; &gt; ? &lt;");
    expect(highlightCode("const x = 1; &")).toContain("; &amp;");
    expect(highlightCode("")).toBe("");
  });

  it("copies CodeBlock source and resets feedback without changing its source", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const wrapper = mount(CodeBlock, { props: { code: "<b>example</b>" } });
    await wrapper.get("button").trigger("click");
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith("<b>example</b>");
    expect(wrapper.get("button").text()).toBe("已复制");
    await vi.advanceTimersByTimeAsync(1500);
    expect(wrapper.get("button").text()).toBe("复制");
    expect(wrapper.get("code").text()).toBe("<b>example</b>");
    wrapper.unmount();
  });

  it("does not claim CodeBlock copy success when clipboard permission is denied", async () => {
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn<() => Promise<void>>().mockRejectedValue(new Error("denied")) },
    });
    const wrapper = mount(CodeBlock, { props: { code: "example" } });
    await wrapper.get("button").trigger("click");
    await flushPromises();
    expect(wrapper.get("button").text()).toBe("复制");
    wrapper.unmount();
  });

  it.each([240, "20rem"])("keeps WebPreview sandbox, tabs and height %s", async (height) => {
    vi.useFakeTimers();
    const writeText = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const wrapper = mount(WebPreview, { props: { html: "<p>safe example</p>", height } });
    expect(wrapper.get("iframe").attributes("sandbox")).toBe("allow-scripts");
    expect(wrapper.get("iframe").attributes("style")).toContain(
      typeof height === "number" ? "240px" : height,
    );
    await wrapper.get('[role="tab"]:nth-child(2)').trigger("click");
    expect(wrapper.find("iframe").exists()).toBe(false);
    expect(wrapper.get("code").text()).toBe("<p>safe example</p>");
    await wrapper.get('[role="tab"]:first-child').trigger("click");
    expect(wrapper.get("iframe").attributes("srcdoc")).toBe("<p>safe example</p>");
    await wrapper.get(".ai-web-preview-copy").trigger("click");
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith("<p>safe example</p>");
    expect(wrapper.get(".ai-web-preview-copy").text()).toBe("已复制");
    await vi.advanceTimersByTimeAsync(1500);
    expect(wrapper.get(".ai-web-preview-copy").text()).toBe("复制");
    wrapper.unmount();
  });

  it.each([false, true])(
    "keeps Switch text prompts and disabled behavior (inline=%s)",
    async (inlinePrompt) => {
      const checked = ref(false);
      const disabled = ref(false);
      const wrapper = mount({
        components: { Switch },
        setup: () => ({ checked, disabled, inlinePrompt }),
        template: `<Switch v-model="checked" :disabled="disabled" :inline-prompt="inlinePrompt" active-text="开" inactive-text="关" size="sm" aria-label="测试开关" />`,
      });
      expect(wrapper.text()).toContain("关");
      const control = wrapper.get('[role="switch"]');
      await control.trigger("click");
      expect(checked.value).toBe(true);
      expect(wrapper.text()).toContain("开");
      expect(control.attributes("aria-checked")).toBe("true");
      disabled.value = true;
      await nextTick();
      await control.trigger("click");
      expect(checked.value).toBe(true);
      wrapper.unmount();
    },
  );

  it.each([false, true])("keeps Switch icon prompts (inline=%s)", async (inlinePrompt) => {
    const wrapper = mount(Switch, {
      props: {
        defaultValue: true,
        inlinePrompt,
        activeIcon: "lucide:check",
        inactiveIcon: "lucide:x",
      },
      attrs: { "aria-label": "图标开关" },
    });
    expect(wrapper.findComponent({ name: "Icon" }).exists()).toBe(true);
    expect(wrapper.get('[role="switch"]').attributes("aria-checked")).toBe("true");
    wrapper.unmount();
  });

  it.each([false, "自定义错误"])(
    "keeps MessageBox validator rejection %s, confirmation and cancellation",
    async (rejection) => {
      const wrapper = mount(MessageBoxModal, {
        props: {
          open: true,
          title: "输入校验",
          message: "请输入名称",
          showInput: true,
          showCancelButton: true,
          inputErrorMessage: "格式错误",
          inputValidator: (value: string) => value === "valid" || rejection,
        },
        attachTo: document.body,
      });
      await flushPromises();
      const confirm = wrapper.findAllComponents(Button).find((button) => button.text() === "确定")!;
      await confirm.trigger("click");
      expect(document.body.textContent).toContain(rejection || "格式错误");
      expect(wrapper.emitted("confirm")).toBeUndefined();
      await wrapper.findComponent(Input).setValue("valid");
      await confirm.trigger("click");
      expect(wrapper.emitted("confirm")?.[0]).toEqual(["valid"]);
      await wrapper
        .findAllComponents(Button)
        .find((button) => button.text() === "取消")!
        .trigger("click");
      expect(wrapper.emitted("cancel")?.[0]).toEqual(["cancel"]);
      wrapper.unmount();
    },
  );
});
