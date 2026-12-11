import "../env.d.ts";
import { describe, expect, it, vi } from "vite-plus/test";
import { flushPromises, mount } from "@vue/test-utils";
import { ref } from "vue";
import AccordionList from "../components/accordion-list/AccordionList.vue";
import ConfirmDialog from "../components/confirm-dialog/ConfirmDialog.vue";
import DataTable from "../components/data-table/DataTable.vue";
import MenuDropdown from "../components/menu-dropdown/MenuDropdown.vue";
import ModalDialog from "../components/modal-dialog/ModalDialog.vue";
import PaginationBar from "../components/pagination-bar/PaginationBar.vue";
import SelectMenu from "../components/select-menu/SelectMenu.vue";
import TabNav from "../components/tab-nav/TabNav.vue";

describe("composed controls (components layer)", () => {
  it("TabNav renders items as props and emits the next tab", async () => {
    const wrapper = mount(
      {
        components: { TabNav },
        setup: () => ({ tab: ref("概览") }),
        template: `<TabNav v-model="tab" label="任务详情" :items="['概览', '产物']" /><output>{{ tab }}</output>`,
      },
      { attachTo: document.body },
    );
    const triggers = wrapper.findAll("button");
    expect(triggers.map((t) => t.text())).toEqual(["概览", "产物"]);
    await triggers[1].trigger("mousedown");
    expect(wrapper.find("output").text()).toBe("产物");
    wrapper.unmount();
  });

  it("SelectMenu selects from options passed as props", async () => {
    const wrapper = mount(
      {
        components: { SelectMenu },
        setup: () => ({ value: ref("a") }),
        template: `
          <SelectMenu v-model="value" :options="[{ value: 'a', label: '工程' }, { value: 'b', label: '文档' }]" />
          <output>{{ value }}</output>`,
      },
      { attachTo: document.body },
    );
    await flushPromises();
    expect(wrapper.get("button").text()).toContain("工程");
    await wrapper.get("button").trigger("pointerdown", { button: 0, ctrlKey: false });
    const options = Array.from(document.body.querySelectorAll('[role="option"]'));
    options[1]?.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
    await flushPromises();
    expect(wrapper.find("output").text()).toBe("b");
    wrapper.unmount();
  });

  it("ModalDialog binds title/description props and v-model open state", async () => {
    const wrapper = mount(
      {
        components: { ModalDialog },
        setup: () => ({ open: ref(true) }),
        template: `
          <ModalDialog v-model:open="open" title="编辑记忆" description="保存后需重新审核。">
            <p>表单正文</p>
            <template #footer><button type="button">保存</button></template>
          </ModalDialog>
          <output>{{ open }}</output>`,
      },
      { attachTo: document.body },
    );
    await flushPromises();
    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain("编辑记忆");
    expect(dialog?.textContent).toContain("表单正文");
    expect(dialog?.textContent).toContain("保存");
    wrapper.unmount();
  });

  it("ConfirmDialog emits confirm and cancel from its prop-driven actions", async () => {
    const onConfirm = vi.fn<() => void>();
    const onCancel = vi.fn<() => void>();
    const wrapper = mount(
      {
        components: { ConfirmDialog },
        setup: () => ({ open: ref(true), onConfirm, onCancel }),
        template: `
          <ConfirmDialog
            v-model:open="open"
            title="停止任务？"
            message="确认后请求取消该任务。"
            confirm-label="确认停止"
            danger
            @confirm="onConfirm"
            @cancel="onCancel"
          />`,
      },
      { attachTo: document.body },
    );
    await flushPromises();
    const buttons = Array.from(document.body.querySelectorAll("button"));
    const confirm = buttons.find((b) => b.textContent?.includes("确认停止"));
    const cancel = buttons.find((b) => b.textContent?.includes("取消"));
    confirm?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    cancel?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flushPromises();
    expect(onCancel).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it("MenuDropdown emits the selected item value", async () => {
    const wrapper = mount(
      {
        components: { MenuDropdown },
        setup: () => ({ picked: ref("") }),
        template: `
          <MenuDropdown label="操作" :items="[{ value: 'edit', label: '编辑' }, { value: 'del', label: '删除', danger: true }]" @select="picked = $event" />
          <output>{{ picked }}</output>`,
      },
      { attachTo: document.body },
    );
    await wrapper.get("button").trigger("click");
    await flushPromises();
    const item = Array.from(document.body.querySelectorAll('[role="menuitem"]')).find((el) =>
      el.textContent?.includes("删除"),
    );
    item?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flushPromises();
    expect(wrapper.find("output").text()).toBe("del");
    wrapper.unmount();
  });

  it("DataTable renders columns/rows from props and cell slots", async () => {
    const wrapper = mount(DataTable, {
      props: {
        columns: [
          { key: "name", label: "名称" },
          { key: "size", label: "大小", align: "right" as const },
        ],
        rows: [{ id: "1", name: "柜体", size: 42 }],
        rowKey: "id",
      },
      slots: { "cell-size": "{{ row.size }} KB" },
    });
    await flushPromises();
    expect(wrapper.findAll("th").map((c) => c.text())).toEqual(["名称", "大小"]);
    expect(wrapper.text()).toContain("柜体");
    expect(wrapper.text()).toContain("42 KB");
    wrapper.unmount();

    const empty = mount(DataTable, {
      props: { columns: [{ key: "name", label: "名称" }], rows: [], rowKey: "id" },
    });
    await flushPromises();
    expect(empty.text()).toContain("暂无数据");
    empty.unmount();
  });

  it("PaginationBar derives pages from total and emits page changes", async () => {
    const wrapper = mount(
      {
        components: { PaginationBar },
        setup: () => ({ page: ref(1) }),
        template: `<PaginationBar v-model:page="page" :total="30" :items-per-page="10" /><output>{{ page }}</output>`,
      },
      { attachTo: document.body },
    );
    const next = wrapper.findAll("button").find((b) => b.text().includes("下一页"));
    await next?.trigger("click");
    expect(wrapper.find("output").text()).toBe("2");
    wrapper.unmount();
  });

  it("AccordionList expands items passed as props", async () => {
    const wrapper = mount(AccordionList, {
      props: {
        items: [
          { value: "a", title: "第一组", content: "第一组正文" },
          { value: "b", title: "第二组", content: "第二组正文" },
        ],
      },
      attachTo: document.body,
    });
    const triggers = wrapper.findAll("button");
    expect(triggers.map((t) => t.text())).toEqual(["第一组", "第二组"]);
    await triggers[0].trigger("click");
    expect(triggers[0].attributes("data-state")).toBe("open");
    expect(wrapper.text()).toContain("第一组正文");
    wrapper.unmount();
  });
});
