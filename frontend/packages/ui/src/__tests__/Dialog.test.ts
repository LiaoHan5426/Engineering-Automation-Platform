import "../env.d.ts";
import { describe, expect, it } from "vite-plus/test";
import { flushPromises, mount } from "@vue/test-utils";
import { ref } from "vue";
import Dialog from "../ui/dialog/Dialog.vue";
import DialogClose from "../ui/dialog/DialogClose.vue";
import DialogContent from "../ui/dialog/DialogContent.vue";
import DialogDescription from "../ui/dialog/DialogDescription.vue";
import DialogTitle from "../ui/dialog/DialogTitle.vue";
import DialogTrigger from "../ui/dialog/DialogTrigger.vue";

describe("Dialog", () => {
  it("opens through its trigger and closes through DialogClose", async () => {
    const wrapper = mount(
      {
        components: {
          Dialog,
          DialogTrigger,
          DialogContent,
          DialogTitle,
          DialogDescription,
          DialogClose,
        },
        setup() {
          return { open: ref(false) };
        },
        template: `
          <Dialog v-model:open="open">
            <DialogTrigger>打开</DialogTrigger>
            <DialogContent>
              <DialogTitle>停止任务？</DialogTitle>
              <DialogDescription>确认后请求取消该任务。</DialogDescription>
              <DialogClose>返回</DialogClose>
            </DialogContent>
          </Dialog>
          <output>{{ open }}</output>`,
      },
      { attachTo: document.body },
    );
    await wrapper.get("button").trigger("click");
    await flushPromises();
    expect(wrapper.find("output").text()).toBe("true");
    expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain("停止任务？");
    const close = Array.from(document.body.querySelectorAll("button")).find(
      (el) => el.textContent === "返回",
    );
    close?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flushPromises();
    expect(wrapper.find("output").text()).toBe("false");
    wrapper.unmount();
  });
});
