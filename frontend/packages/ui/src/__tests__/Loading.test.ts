import "../env.d.ts";
import { describe, expect, it } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import { nextTick, ref } from "vue";
import { Loading, LoadingService, vLoading } from "../ui/loading";

describe("Loading", () => {
  it("renders declarative Loading overlay when loading is true", async () => {
    const loading = ref(true);
    const wrapper = mount({
      components: { Loading },
      setup() {
        return { loading };
      },
      template: `<Loading :loading="loading" text="数据加载中"><div>内容区域</div></Loading>`,
    });
    expect(wrapper.find(".ui-loading-mask").exists()).toBe(true);
    expect(wrapper.text()).toContain("数据加载中");

    loading.value = false;
    await nextTick();
    expect(wrapper.find(".ui-loading-mask").exists()).toBe(false);
    wrapper.unmount();
  });

  it("mounts and unmounts vLoading directive on host element", async () => {
    const loading = ref(true);
    const wrapper = mount(
      {
        directives: { loading: vLoading },
        setup() {
          return { loading };
        },
        template: `<div v-loading="loading" eap-loading-text="指令加载中">内容</div>`,
      },
      { attachTo: document.body },
    );
    expect(wrapper.find(".ui-loading-mask").exists()).toBe(true);
    expect(wrapper.text()).toContain("指令加载中");

    loading.value = false;
    await nextTick();
    expect(wrapper.find(".ui-loading-mask").exists()).toBe(false);
    wrapper.unmount();
  });

  it("supports LoadingService.service and close()", () => {
    const instance = LoadingService.service({ text: "全局加载中", lock: true });
    expect(document.body.querySelector(".ui-loading-mask")?.textContent).toContain("全局加载中");
    expect(document.body.style.overflow).toBe("hidden");

    instance.close();
    expect(document.body.querySelector(".ui-loading-mask")).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });
});
