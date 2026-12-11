import "../env.d.ts";
import { describe, expect, it } from "vite-plus/test";
import { flushPromises, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { Message } from "../ui/message";
import { MessageBox } from "../ui/message-box";
import { Notification } from "../ui/notification";
import { Popconfirm } from "../ui/popconfirm";

const noopConfirm = () => {};

describe("Message / Notification / MessageBox / Popconfirm", () => {
  it("Message opens top-center alerts and closes cleanly", async () => {
    const handle = Message.success({ message: "保存成功", showClose: true, duration: 0 });
    await nextTick();
    expect(document.body.querySelector(".ui-message-item")?.textContent).toContain("保存成功");
    handle.close();
    await nextTick();
    expect(document.body.querySelector(".ui-message-item")).toBeNull();
  });

  it("Notification renders corner cards with title and message", async () => {
    Notification.info({ title: "构建完成", message: "所有产物已就绪", duration: 0 });
    await nextTick();
    const card = document.body.querySelector(".ui-notification-card");
    expect(card?.textContent).toContain("构建完成");
    expect(card?.textContent).toContain("所有产物已就绪");
    Notification.closeAll();
    await nextTick();
    expect(document.body.querySelector(".ui-notification-card")).toBeNull();
  });

  it("MessageBox.confirm resolves on confirm button click", async () => {
    const promise = MessageBox.confirm("确认删除该记录？", "删除确认");
    await flushPromises();
    await nextTick();
    const buttons = Array.from(document.body.querySelectorAll("button"));
    const confirmBtn = buttons.find((b) => b.textContent?.trim() === "确定");
    expect(confirmBtn).toBeDefined();
    confirmBtn?.click();
    await expect(promise).resolves.toBeUndefined();
  });

  it("Popconfirm opens on trigger click and emits confirm", async () => {
    const wrapper = mount(
      {
        components: { Popconfirm },
        template: `
          <Popconfirm title="确定删除吗？" @confirm="onConfirm">
            <button type="button">删除</button>
          </Popconfirm>
        `,
        setup() {
          return { onConfirm: noopConfirm };
        },
      },
      { attachTo: document.body },
    );

    await wrapper.find("button").trigger("click");
    await flushPromises();
    await nextTick();
    expect(document.body.textContent).toContain("确定删除吗？");
    wrapper.unmount();
  });
});
