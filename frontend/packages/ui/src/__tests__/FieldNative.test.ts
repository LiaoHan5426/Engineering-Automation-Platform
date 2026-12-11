import "../env.d.ts";
import { describe, expect, it } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import Field from "../components/field/Field.vue";

describe("Field native control contract", () => {
  it("masks passwords in the actual input and links the label", async () => {
    const wrapper = mount(Field, {
      props: {
        label: "API Key",
        type: "password",
        id: "api-key",
        autocomplete: "new-password",
        modelValue: "secret",
      },
    });
    const input = wrapper.get("input");
    expect(input.attributes("type")).toBe("password");
    expect(input.attributes("id")).toBe("api-key");
    expect(input.attributes("autocomplete")).toBe("new-password");
    expect(wrapper.get("label").attributes("for")).toBe("api-key");
    expect(wrapper.attributes("type")).toBeUndefined();
    await input.setValue("updated");
    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["updated"]);
    wrapper.unmount();
  });
  it.each([undefined, "number"] as const)("preserves string updates for type %s", async (type) => {
    const wrapper = mount(Field, { props: { label: "Count", type, modelValue: "12" } });
    const input = wrapper.get("input");
    expect(input.attributes("type")).toBe(type ?? "text");
    expect(input.attributes("id")).toBeTruthy();
    expect(wrapper.get("label").attributes("for")).toBe(input.attributes("id"));
    await input.setValue("42");
    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["42"]);
    wrapper.unmount();
  });
  it("keeps file selection separate from text type and model", async () => {
    const wrapper = mount(Field, {
      props: { label: "Upload", file: true, type: "password", accept: ".txt" },
    });
    const input = wrapper.get("input");
    expect(input.attributes("type")).toBe("file");
    expect(input.attributes("accept")).toBe(".txt");
    const file = new File(["hello"], "hello.txt");
    Object.defineProperty(input.element, "files", { value: [file] });
    await input.trigger("change");
    expect(wrapper.emitted("file-change")?.[0]).toEqual([file]);
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    wrapper.unmount();
  });
  it("links multiline/select labels without leaking password/autocomplete to Select", () => {
    for (const props of [{ multiline: true }, { options: [{ value: "a", label: "A" }] }]) {
      const wrapper = mount(Field, {
        props: { label: "Choice", ...props, type: "password", autocomplete: "off" },
      });
      const control = wrapper.get("textarea, [role=combobox]");
      expect(control.attributes("id")).toBeTruthy();
      expect(wrapper.get("label").attributes("for")).toBe(control.attributes("id"));
      expect(control.attributes("type")).not.toBe("password");
      expect(control.attributes("autocomplete")).toBe(props.options ? undefined : "off");
      wrapper.unmount();
    }
  });
});
