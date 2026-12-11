import "../env.d.ts";
import { describe, expect, it } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import { ref } from "vue";
import Tabs from "../ui/tabs/Tabs.vue";
import TabsContent from "../ui/tabs/TabsContent.vue";
import TabsList from "../ui/tabs/TabsList.vue";
import TabsTrigger from "../ui/tabs/TabsTrigger.vue";

describe("Tabs", () => {
  it("marks the active tab and switches on click", async () => {
    const wrapper = mount(
      {
        components: { Tabs, TabsList, TabsTrigger, TabsContent },
        setup() {
          return { tab: ref("概览") };
        },
        template: `
          <Tabs v-model="tab">
            <TabsList aria-label="任务详情标签">
              <TabsTrigger value="概览">概览</TabsTrigger>
              <TabsTrigger value="产物">产物</TabsTrigger>
            </TabsList>
            <TabsContent value="概览">概览内容</TabsContent>
            <TabsContent value="产物">产物内容</TabsContent>
          </Tabs>`,
      },
      { attachTo: document.body },
    );
    const triggers = wrapper.findAll("button");
    expect(triggers[0].attributes("data-state")).toBe("active");
    expect(wrapper.text()).toContain("概览内容");
    await triggers[1].trigger("mousedown");
    expect(triggers[1].attributes("data-state")).toBe("active");
    expect(wrapper.text()).toContain("产物内容");
    wrapper.unmount();
  });
});
