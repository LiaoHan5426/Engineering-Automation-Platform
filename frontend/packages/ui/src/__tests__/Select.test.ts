import "../env.d.ts";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { flushPromises, mount } from "@vue/test-utils";
import { ref } from "vue";
import Select from "../ui/select/Select.vue";
import SelectContent from "../ui/select/SelectContent.vue";
import SelectItem from "../ui/select/SelectItem.vue";
import SelectTrigger from "../ui/select/SelectTrigger.vue";
import SelectValue from "../ui/select/SelectValue.vue";

function mountSelect(disabled = false) {
  return mount(
    {
      components: { Select, SelectTrigger, SelectValue, SelectContent, SelectItem },
      setup() {
        return { value: ref("a"), disabled };
      },
      template: `
        <Select v-model="value" :disabled="disabled">
          <SelectTrigger><SelectValue placeholder="请选择" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="a">工程</SelectItem>
            <SelectItem value="b">文档</SelectItem>
          </SelectContent>
        </Select>
        <output>{{ value }}</output>`,
    },
    { attachTo: document.body },
  );
}

describe("Select", () => {
  it("shows the selected label once items have registered", async () => {
    const wrapper = mountSelect();
    await flushPromises();
    expect(wrapper.get("button").text()).toContain("工程");
    wrapper.unmount();
  });

  it("opens on pointerdown and selects an item", async () => {
    const wrapper = mountSelect();
    await flushPromises();
    await wrapper.get("button").trigger("pointerdown", { button: 0, ctrlKey: false });
    const options = Array.from(document.body.querySelectorAll('[role="option"]'));
    expect(options.map((o) => o.textContent)).toEqual(["工程", "文档"]);
    options[1]?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    options[1]?.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    options[1]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flushPromises();
    expect(wrapper.find("output").text()).toBe("b");
    expect(wrapper.get("button").text()).toContain("文档");
    wrapper.unmount();
  });

  it("keeps trigger styles in the components layer so layered consumer overrides can win the cascade", () => {
    // Same contract as Button: unlayered trigger rules would beat every
    // `@layer components` size override in consuming apps (jsdom cannot
    // compute the Vite SCSS cascade, so assert the layer placement).
    const source = readFileSync("src/ui/select/SelectTrigger.vue", "utf8");
    const layerAt = source.indexOf("@layer components");
    expect(layerAt).toBeGreaterThanOrEqual(0);
    expect(source.indexOf(".ui-select-trigger")).toBeGreaterThan(layerAt);
  });

  it("disables the trigger", async () => {
    const wrapper = mountSelect(true);
    await flushPromises();
    expect(wrapper.get("button").attributes("disabled")).toBeDefined();
    wrapper.unmount();
  });

  it("supports options prop directly on Select", async () => {
    const wrapper = mount(
      {
        components: { Select },
        setup: () => ({
          value: ref("a"),
          options: [
            { value: "a", label: "工程" },
            { value: "b", label: "文档" },
          ],
        }),
        template: `<Select v-model="value" :options="options" placeholder="请选择" />`,
      },
      { attachTo: document.body },
    );
    await flushPromises();
    expect(wrapper.get("button").text()).toContain("工程");
    await wrapper.get("button").trigger("pointerdown", { button: 0, ctrlKey: false });
    await flushPromises();
    expect(document.body.textContent).toContain("文档");
    wrapper.unmount();
  });
});
