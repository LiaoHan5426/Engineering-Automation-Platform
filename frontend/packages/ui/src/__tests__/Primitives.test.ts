import "../env.d.ts";
import { describe, expect, it } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import { ref } from "vue";
import Alert from "../ui/alert/Alert.vue";
import AlertDescription from "../ui/alert/AlertDescription.vue";
import AlertTitle from "../ui/alert/AlertTitle.vue";
import Card from "../ui/card/Card.vue";
import CardContent from "../ui/card/CardContent.vue";
import CardHeader from "../ui/card/CardHeader.vue";
import CardTitle from "../ui/card/CardTitle.vue";
import Checkbox from "../ui/checkbox/Checkbox.vue";
import Input from "../ui/input/Input.vue";
import Label from "../ui/label/Label.vue";
import Progress from "../ui/progress/Progress.vue";
import RadioGroup from "../ui/radio-group/RadioGroup.vue";
import RadioGroupItem from "../ui/radio-group/RadioGroupItem.vue";
import Separator from "../ui/separator/Separator.vue";
import Skeleton from "../ui/skeleton/Skeleton.vue";
import Switch from "../ui/switch/Switch.vue";
import Textarea from "../ui/textarea/Textarea.vue";

describe("P0 primitives", () => {
  it("Input and Textarea round-trip v-model", async () => {
    const input = mount(Input, { props: { modelValue: "a" } });
    await input.get("input").setValue("b");
    expect(input.emitted("update:modelValue")).toEqual([["b"]]);
    input.unmount();

    const textarea = mount(Textarea, { props: { modelValue: "" } });
    await textarea.get("textarea").setValue("正文");
    expect(textarea.emitted("update:modelValue")).toEqual([["正文"]]);
    textarea.unmount();
  });

  it("Checkbox and Switch toggle their checked state", async () => {
    const checkbox = mount(
      {
        components: { Checkbox },
        setup: () => ({ checked: ref(false) }),
        template: `<Checkbox v-model="checked" aria-label="同意" />`,
      },
      { attachTo: document.body },
    );
    await checkbox.get("button").trigger("click");
    expect(checkbox.get("button").attributes("data-state")).toBe("checked");
    checkbox.unmount();

    const toggle = mount(
      {
        components: { Switch },
        setup: () => ({ checked: ref(false) }),
        template: `<Switch v-model="checked" aria-label="启用" />`,
      },
      { attachTo: document.body },
    );
    await toggle.get("button").trigger("click");
    expect(toggle.get("button").attributes("data-state")).toBe("checked");
    toggle.unmount();
  });

  it("RadioGroup selects an item", async () => {
    const wrapper = mount(
      {
        components: { RadioGroup, RadioGroupItem, Label },
        setup: () => ({ value: ref("a") }),
        template: `
          <RadioGroup v-model="value">
            <RadioGroupItem value="a" aria-label="甲" />
            <RadioGroupItem value="b" aria-label="乙" />
          </RadioGroup>`,
      },
      { attachTo: document.body },
    );
    const items = wrapper.findAll("button");
    await items[1].trigger("click");
    expect(items[1].attributes("data-state")).toBe("checked");
    wrapper.unmount();
  });

  it("Alert maps legacy tone to variant and Card composes its parts", () => {
    const alert = mount(Alert, {
      props: { tone: "danger" },
      slots: { default: "失败" },
    });
    expect(alert.attributes("data-variant")).toBe("destructive");
    expect(alert.attributes("role")).toBe("alert");
    alert.unmount();

    const card = mount({
      components: { Card, CardHeader, CardTitle, CardContent },
      template: `<Card><CardHeader><CardTitle>标题</CardTitle></CardHeader><CardContent>正文</CardContent></Card>`,
    });
    expect(card.text()).toContain("标题");
    expect(card.text()).toContain("正文");
    card.unmount();

    const composed = mount({
      components: { Alert, AlertTitle, AlertDescription },
      template: `<Alert variant="info"><AlertTitle>提示</AlertTitle><AlertDescription>说明</AlertDescription></Alert>`,
    });
    expect(composed.text()).toContain("提示");
    expect(composed.text()).toContain("说明");
    composed.unmount();
  });

  it("Progress, Skeleton, Separator and Label render their semantics", () => {
    const progress = mount(Progress, { props: { modelValue: 40 } });
    expect(progress.attributes("aria-valuenow")).toBe("40");
    progress.unmount();

    const skeleton = mount(Skeleton);
    expect(skeleton.attributes("aria-hidden")).toBe("true");
    skeleton.unmount();

    const separator = mount(Separator, { props: { orientation: "vertical" } });
    expect(separator.classes()).toContain("ui-separator-vertical");
    separator.unmount();

    const label = mount(Label, { slots: { default: "名称" } });
    expect(label.element.tagName).toBe("LABEL");
    expect(label.text()).toBe("名称");
    label.unmount();
  });
});
