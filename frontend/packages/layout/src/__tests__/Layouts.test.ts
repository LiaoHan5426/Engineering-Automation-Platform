import "../env.d.ts";
import { defineComponent } from "vue";
import { describe, expect, it } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import { Layout } from "../index";

describe("Layout nesting", () => {
  it("fills the parent content slot with another layout", () => {
    const Nested = defineComponent({
      components: { Layout },
      template:
        '<Layout class="outer"><Layout class="inner"><template #sidebar>侧栏</template>内容</Layout></Layout>',
    });
    const wrapper = mount(Nested);
    const outer = wrapper.get(".outer");
    const inner = outer.get(".inner");
    expect(outer.get("main, .layout-content").element.contains(inner.element)).toBe(true);
    expect(inner.get("aside").text()).toBe("侧栏");
    expect(inner.text()).toContain("内容");
    wrapper.unmount();
  });
});
