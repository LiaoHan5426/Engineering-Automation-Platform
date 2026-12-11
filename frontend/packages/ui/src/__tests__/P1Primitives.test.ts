import "../env.d.ts";
import { describe, expect, it } from "vite-plus/test";
import { mount } from "@vue/test-utils";
import { ref } from "vue";
import Accordion from "../ui/accordion/Accordion.vue";
import AccordionContent from "../ui/accordion/AccordionContent.vue";
import AccordionItem from "../ui/accordion/AccordionItem.vue";
import AccordionTrigger from "../ui/accordion/AccordionTrigger.vue";
import Avatar from "../ui/avatar/Avatar.vue";
import AvatarFallback from "../ui/avatar/AvatarFallback.vue";
import Breadcrumb from "../ui/breadcrumb/Breadcrumb.vue";
import BreadcrumbItem from "../ui/breadcrumb/BreadcrumbItem.vue";
import BreadcrumbLink from "../ui/breadcrumb/BreadcrumbLink.vue";
import BreadcrumbList from "../ui/breadcrumb/BreadcrumbList.vue";
import BreadcrumbPage from "../ui/breadcrumb/BreadcrumbPage.vue";
import BreadcrumbSeparator from "../ui/breadcrumb/BreadcrumbSeparator.vue";
import ScrollArea from "../ui/scroll-area/ScrollArea.vue";
import Slider from "../ui/slider/Slider.vue";
import Toggle from "../ui/toggle/Toggle.vue";
import ToggleGroup from "../ui/toggle/ToggleGroup.vue";
import ToggleGroupItem from "../ui/toggle/ToggleGroupItem.vue";

describe("P1 primitives", () => {
  it("Accordion expands an item", async () => {
    const wrapper = mount(
      {
        components: { Accordion, AccordionItem, AccordionTrigger, AccordionContent },
        template: `
          <Accordion type="single" collapsible>
            <AccordionItem value="a">
              <AccordionTrigger>标题</AccordionTrigger>
              <AccordionContent>展开正文</AccordionContent>
            </AccordionItem>
          </Accordion>`,
      },
      { attachTo: document.body },
    );
    await wrapper.get("button").trigger("click");
    expect(wrapper.get("button").attributes("data-state")).toBe("open");
    expect(wrapper.text()).toContain("展开正文");
    wrapper.unmount();
  });

  it("Toggle and ToggleGroup track pressed state", async () => {
    const single = mount(Toggle, {
      props: { "aria-label": "加粗" },
      slots: { default: "B" },
      attachTo: document.body,
    });
    await single.get("button").trigger("click");
    expect(single.get("button").attributes("data-state")).toBe("on");
    single.unmount();

    const group = mount(
      {
        components: { ToggleGroup, ToggleGroupItem },
        setup: () => ({ value: ref("left") }),
        template: `
          <ToggleGroup v-model="value" type="single">
            <ToggleGroupItem value="left">左</ToggleGroupItem>
            <ToggleGroupItem value="right">右</ToggleGroupItem>
          </ToggleGroup>`,
      },
      { attachTo: document.body },
    );
    const items = group.findAll("button");
    await items[1].trigger("click");
    expect(items[1].attributes("data-state")).toBe("on");
    group.unmount();
  });

  it("Breadcrumb, Avatar, ScrollArea and Slider render", () => {
    const crumb = mount({
      components: {
        Breadcrumb,
        BreadcrumbList,
        BreadcrumbItem,
        BreadcrumbLink,
        BreadcrumbPage,
        BreadcrumbSeparator,
      },
      template: `
          <Breadcrumb><BreadcrumbList>
            <BreadcrumbItem><BreadcrumbLink href="/a">工作台</BreadcrumbLink></BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem><BreadcrumbPage>任务</BreadcrumbPage></BreadcrumbItem>
          </BreadcrumbList></Breadcrumb>`,
    });
    expect(crumb.get("nav").attributes("aria-label")).toBe("breadcrumb");
    expect(crumb.get("a").attributes("href")).toBe("/a");
    expect(crumb.text()).toContain("任务");
    crumb.unmount();

    const avatar = mount({
      components: { Avatar, AvatarFallback },
      template: `<Avatar><AvatarFallback>EAP</AvatarFallback></Avatar>`,
    });
    expect(avatar.text()).toContain("EAP");
    avatar.unmount();

    const scroll = mount(ScrollArea, { slots: { default: "<p>长内容</p>" } });
    expect(scroll.text()).toContain("长内容");
    scroll.unmount();

    const slider = mount(
      {
        components: { Slider },
        setup: () => ({ value: ref([40]) }),
        template: `<Slider v-model="value" :max="100" />`,
      },
      { attachTo: document.body },
    );
    expect(slider.findAll('[role="slider"]').length).toBe(1);
    slider.unmount();
  });
});
