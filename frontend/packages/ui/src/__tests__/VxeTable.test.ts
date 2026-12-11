import "../env.d.ts";
import { createApp, defineComponent, nextTick } from "vue";
import { describe, expect, it } from "vite-plus/test";
import { flushPromises, mount } from "@vue/test-utils";
import { setupVxeTable, useVxeGrid, VxeColumn, VxeGridApi, VxeTable } from "../plugin/vxe-table";

describe("vxe-table V4 plugin", () => {
  it("renders VxeTable and VxeColumn from plugin/vxe-table", async () => {
    const wrapper = mount({
      components: { VxeTable, VxeColumn },
      template: `
        <VxeTable :data="[{ id: '1', name: '柜体' }]">
          <VxeColumn field="name" title="名称" />
        </VxeTable>
      `,
    });
    await flushPromises();
    await nextTick();
    expect(wrapper.find(".vxe-table").exists()).toBe(true);
    expect(wrapper.text()).toContain("名称");
    expect(wrapper.text()).toContain("柜体");
    wrapper.unmount();
  });

  it("registers global VxeTable components and config via setupVxeTable", () => {
    let configured = false;
    const app = createApp({ template: "<div />" });
    setupVxeTable(app, {
      configVxeTable() {
        configured = true;
      },
    });
    expect(configured).toBe(true);
    expect(app.component("VxeTable")).toBeDefined();
    expect(app.component("VxeColumn")).toBeDefined();
    expect(app.component("VxeGrid")).toBeDefined();
  });

  it("useVxeGrid renders Grid, toolbar title, and supports VxeGridApi updates", async () => {
    const Host = defineComponent({
      setup() {
        const [Grid, gridApi] = useVxeGrid<{ id: string; name: string; status: string }>({
          tableTitle: "任务列表",
          tableTitleHelp: "实时状态",
          gridOptions: {
            columns: [
              { field: "name", title: "名称" },
              { field: "status", title: "状态", cellRender: { name: "CellBadge" } },
            ],
            data: [{ id: "1", name: "构建", status: "已完成" }],
          },
        });
        return { Grid, gridApi };
      },
      template: `<component :is="Grid" />`,
    });

    const wrapper = mount(Host);
    await flushPromises();
    await nextTick();
    expect(wrapper.find(".eap-vxe-grid").exists()).toBe(true);
    expect(wrapper.text()).toContain("任务列表");
    expect(wrapper.text()).toContain("实时状态");
    expect(wrapper.text()).toContain("构建");
    expect(wrapper.text()).toContain("已完成");

    const api = wrapper.vm.gridApi as VxeGridApi<{ id: string; name: string; status: string }>;
    api.setGridOptions({
      data: [{ id: "2", name: "部署", status: "进行中" }],
    });
    await flushPromises();
    await nextTick();
    expect(wrapper.text()).toContain("部署");
    expect(wrapper.text()).toContain("进行中");
    wrapper.unmount();
  });

  it("VxeTable supports component columns/rows configuration mode", async () => {
    const wrapper = mount(VxeTable, {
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
    await nextTick();
    expect(wrapper.findAll("th").map((c) => c.text())).toEqual(["名称", "大小"]);
    expect(wrapper.text()).toContain("柜体");
    expect(wrapper.text()).toContain("42 KB");
    wrapper.unmount();
  });

  it("useVxeGrid supports pagerConfig, proxyConfig pagination and action column slot", async () => {
    const allRows = Array.from({ length: 6 }, (_, i) => ({
      id: String(i + 1),
      name: `任务-${i + 1}`,
    }));
    const Host = defineComponent({
      components: { VxeTable },
      setup() {
        const [, gridApi] = useVxeGrid({
          gridOptions: {
            pagerConfig: { enabled: true, pageSize: 2 },
            proxyConfig: {
              ajax: {
                query: async ({ page }: { page: { currentPage: number; pageSize: number } }) => {
                  const start = (page.currentPage - 1) * page.pageSize;
                  return {
                    items: allRows.slice(start, start + page.pageSize),
                    total: allRows.length,
                  };
                },
              },
            },
            columns: [
              { field: "name", title: "名称" },
              { title: "操作", slots: { default: "action" } },
            ],
          },
        });
        return { gridApi };
      },
      template: `
        <VxeTable :api="gridApi">
          <template #action="{ row }">
            <button type="button">编辑-{{ row.name }}</button>
          </template>
        </VxeTable>
      `,
    });

    const wrapper = mount(Host);
    await flushPromises();
    await nextTick();
    expect(wrapper.text()).toContain("任务-1");
    expect(wrapper.text()).toContain("编辑-任务-1");
    expect(wrapper.text()).toContain("共 6 条");
    expect(wrapper.find(".eap-vxe-pager").exists()).toBe(true);
    wrapper.unmount();
  });

  it("useVxeGrid supports toolbarConfig built-in tools and #toolbar-tools slot", async () => {
    let queryCount = 0;
    const Host = defineComponent({
      components: { VxeTable },
      setup() {
        const [, gridApi] = useVxeGrid({
          tableTitle: "工具栏测试",
          gridOptions: {
            toolbarConfig: { refresh: true, zoom: true, custom: true },
            proxyConfig: {
              ajax: {
                query: async () => {
                  queryCount += 1;
                  return { items: [{ id: "1", name: "测试" }], total: 1 };
                },
              },
            },
            columns: [{ field: "name", title: "名称" }],
          },
        });
        return { gridApi };
      },
      template: `
        <VxeTable :api="gridApi">
          <template #toolbar-tools>
            <button type="button" class="custom-tool-btn">自定义工具</button>
          </template>
        </VxeTable>
      `,
    });

    const wrapper = mount(Host, { attachTo: document.body });
    await flushPromises();
    await nextTick();

    expect(wrapper.find(".custom-tool-btn").exists()).toBe(true);
    const buttons = wrapper.findAll(".vxe-tools--operate button.vxe-button");
    expect(buttons.length).toBe(3);

    // Click refresh
    const beforeQuery = queryCount;
    await buttons[0].trigger("click");
    await flushPromises();
    expect(queryCount).toBeGreaterThan(beforeQuery);

    // Click zoom
    await buttons[1].trigger("click");
    await nextTick();
    expect(wrapper.find(".vxe-grid").classes()).toContain("is--maximize");

    // Click custom
    await buttons[2].trigger("click");
    await nextTick();
    expect(wrapper.find(".vxe-table-custom-wrapper").exists()).toBe(true);

    wrapper.unmount();
  });
});
