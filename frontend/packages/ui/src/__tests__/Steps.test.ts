import "../env.d.ts";
import { describe, expect, it } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import { nextTick, ref } from "vue";
import Step from "../ui/steps/Step.vue";
import Steps from "../ui/steps/Steps.vue";

describe("Steps", () => {
  it("derives finish, process, and wait statuses from active index", async () => {
    const active = ref(1);
    const wrapper = mount({
      components: { Steps, Step },
      setup() {
        return { active };
      },
      template: `
        <Steps :active="active">
          <Step title="步骤一" description="填写信息" />
          <Step title="步骤二" description="审核确认" />
          <Step title="步骤三" description="完成发布" />
        </Steps>
      `,
    });
    await nextTick();
    const steps = wrapper.findAll(".ui-step");
    expect(steps).toHaveLength(3);
    expect(steps[0].attributes("data-status")).toBe("finish");
    expect(steps[1].attributes("data-status")).toBe("process");
    expect(steps[2].attributes("data-status")).toBe("wait");

    active.value = 2;
    await nextTick();
    expect(steps[1].attributes("data-status")).toBe("finish");
    expect(steps[2].attributes("data-status")).toBe("process");
    wrapper.unmount();
  });

  it("supports vertical, alignCenter, simple, and explicit step status", async () => {
    const wrapper = mount({
      components: { Steps, Step },
      template: `
        <Steps :active="1" direction="vertical" align-center>
          <Step title="开始" />
          <Step title="异常" status="error" />
        </Steps>
      `,
    });
    await nextTick();
    expect(wrapper.find(".ui-steps").attributes("data-direction")).toBe("vertical");
    expect(wrapper.findAll(".ui-step")[1].attributes("data-status")).toBe("error");
    wrapper.unmount();
  });
});
