import "../env.d.ts";
import { defineComponent, ref } from "vue";
import { describe, expect, it } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  useForm,
} from "../index";

describe("Form", () => {
  it("emits submit from the native form", async () => {
    const wrapper = mount(Form, { slots: { default: "<button type='submit'>保存</button>" } });
    await wrapper.get("form").trigger("submit");
    expect(wrapper.emitted("submit")).toHaveLength(1);
    wrapper.unmount();
  });

  it("shows a field message and blocks an invalid tanstack submit", async () => {
    const submitted = ref(false);
    const Harness = defineComponent({
      components: {
        Form,
        FormControl,
        FormDescription,
        FormField,
        FormItem,
        FormLabel,
        FormMessage,
      },
      setup() {
        const form = useForm({
          defaultValues: { name: "" },
          onSubmit: () => {
            submitted.value = true;
          },
        });
        return { form };
      },
      template: `
        <Form :form="form">
          <FormField name="name" :validators="{ onSubmit: ({ value }) => (value ? undefined : '请填写名称') }">
            <template #default="{ field }">
              <FormItem>
                <FormLabel>名称</FormLabel>
                <FormControl v-slot="control">
                  <input :id="control.id" :value="field.state.value" :aria-invalid="String(control.invalid)" @input="field.handleChange($event.target.value)" />
                </FormControl>
                <FormDescription>最多200字</FormDescription>
                <FormMessage />
              </FormItem>
            </template>
          </FormField>
          <button type="submit">保存</button>
        </Form>
      `,
    });
    const wrapper = mount(Harness);
    await wrapper.get("form").trigger("submit");
    expect(wrapper.text()).toContain("请填写名称");
    expect(submitted.value).toBe(false);
    expect(wrapper.get("input").attributes("aria-invalid")).toBe("true");
    await wrapper.get("input").setValue("结构");
    await wrapper.get("form").trigger("submit");
    expect(submitted.value).toBe(true);
    wrapper.unmount();
  });

  it("supports integrated FormField with automatic slot binding and required validation", async () => {
    const submitted = ref("");
    const Harness = defineComponent({
      components: { Form, FormField, Input },
      setup() {
        const form = useForm({
          defaultValues: { name: "" },
          onSubmit: ({ value }) => {
            submitted.value = value.name;
          },
        });
        return { form };
      },
      template: `
        <Form :form="form">
          <FormField name="name" label="工作区" description="必填项" required>
            <Input />
          </FormField>
          <button type="submit">保存</button>
        </Form>
      `,
    });
    const wrapper = mount(Harness);
    expect(wrapper.text()).toContain("工作区");
    expect(wrapper.text()).toContain("必填项");
    await wrapper.get("form").trigger("submit");
    expect(wrapper.text()).toContain("请填写工作区");
    expect(wrapper.get("input").attributes("aria-invalid")).toBe("true");
    expect(wrapper.get("input").attributes("aria-required")).toBe("true");
    await wrapper.get("input").setValue("eap-core");
    await wrapper.get("form").trigger("submit");
    expect(submitted.value).toBe("eap-core");
    wrapper.unmount();
  });
});
