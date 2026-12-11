import "../env.d.ts";
import { describe, expect, it } from "vite-plus/test";
import { flushPromises, mount } from "@vue/test-utils";
import Field from "../components/field/Field.vue";
describe("Field public behavior", () => {
  it("labels input and emits edited value", async () => {
    const w = mount(Field, { props: { label: "目录", modelValue: "." } });
    expect(w.text()).toContain("目录");
    await w.get("input").setValue("src");
    expect(w.emitted("update:modelValue")).toEqual([["src"]]);
    w.unmount();
  });
  it("renders disabled select trigger with the selected option label", async () => {
    const w = mount(Field, {
      props: {
        label: "项目",
        modelValue: "a",
        options: [{ value: "a", label: "工程" }],
        disabled: true,
      },
      attachTo: document.body,
    });
    await flushPromises();
    const trigger = w.get("button");
    expect(trigger.text()).toContain("工程");
    expect(trigger.attributes("disabled")).toBeDefined();
    w.unmount();
  });
  it("supports multiline editing", async () => {
    const w = mount(Field, { props: { label: "内容", modelValue: "", multiline: true } });
    await w.get("textarea").setValue("文档");
    expect(w.emitted("update:modelValue")).toEqual([["文档"]]);
    w.unmount();
  });
});
