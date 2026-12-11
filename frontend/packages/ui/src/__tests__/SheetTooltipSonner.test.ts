import "../env.d.ts";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { flushPromises, mount } from "@vue/test-utils";
import { ref } from "vue";
import Avatar from "../ui/avatar/Avatar.vue";
import AvatarFallback from "../ui/avatar/AvatarFallback.vue";
import AvatarImage from "../ui/avatar/AvatarImage.vue";
import Card from "../ui/card/Card.vue";
import CardContent from "../ui/card/CardContent.vue";
import CardDescription from "../ui/card/CardDescription.vue";
import CardFooter from "../ui/card/CardFooter.vue";
import Select from "../ui/select/Select.vue";
import SelectContent from "../ui/select/SelectContent.vue";
import SelectGroup from "../ui/select/SelectGroup.vue";
import SelectItem from "../ui/select/SelectItem.vue";
import SelectLabel from "../ui/select/SelectLabel.vue";
import SelectSeparator from "../ui/select/SelectSeparator.vue";
import SelectTrigger from "../ui/select/SelectTrigger.vue";
import SelectValue from "../ui/select/SelectValue.vue";
import Sheet from "../ui/sheet/Sheet.vue";
import SheetClose from "../ui/sheet/SheetClose.vue";
import SheetContent from "../ui/sheet/SheetContent.vue";
import SheetDescription from "../ui/sheet/SheetDescription.vue";
import SheetFooter from "../ui/sheet/SheetFooter.vue";
import SheetHeader from "../ui/sheet/SheetHeader.vue";
import SheetTitle from "../ui/sheet/SheetTitle.vue";
import SheetTrigger from "../ui/sheet/SheetTrigger.vue";
import Sonner from "../ui/sonner/Sonner.vue";
import Tooltip from "../ui/tooltip/Tooltip.vue";
import TooltipContent from "../ui/tooltip/TooltipContent.vue";
import TooltipProvider from "../ui/tooltip/TooltipProvider.vue";
import TooltipTrigger from "../ui/tooltip/TooltipTrigger.vue";

describe("Sheet / Tooltip / Sonner / misc parts", () => {
  it("Sheet opens from its trigger and closes from SheetClose", async () => {
    const wrapper = mount(
      {
        components: {
          Sheet,
          SheetTrigger,
          SheetContent,
          SheetHeader,
          SheetTitle,
          SheetDescription,
          SheetFooter,
          SheetClose,
        },
        setup: () => ({ open: ref(false) }),
        template: `
          <Sheet v-model:open="open">
            <SheetTrigger>打开面板</SheetTrigger>
            <SheetContent side="left">
              <SheetHeader>
                <SheetTitle>导航</SheetTitle>
                <SheetDescription>选择要前往的区域。</SheetDescription>
              </SheetHeader>
              <p>面板正文</p>
              <SheetFooter><SheetClose>关闭</SheetClose></SheetFooter>
            </SheetContent>
          </Sheet>
          <output>{{ open }}</output>`,
      },
      { attachTo: document.body },
    );
    const trigger = wrapper.findAll("button").find((b) => b.text() === "打开面板");
    await trigger?.trigger("click");
    await flushPromises();
    expect(wrapper.find("output").text()).toBe("true");
    expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain("面板正文");
    const close = Array.from(document.body.querySelectorAll("button")).find(
      (b) => b.textContent === "关闭",
    );
    close?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flushPromises();
    expect(wrapper.find("output").text()).toBe("false");
    wrapper.unmount();
  });

  it("Tooltip renders content when open", async () => {
    const wrapper = mount(
      {
        components: { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent },
        template: `
          <TooltipProvider>
            <Tooltip :open="true">
              <TooltipTrigger>悬停</TooltipTrigger>
              <TooltipContent>提示内容</TooltipContent>
            </Tooltip>
          </TooltipProvider>`,
      },
      { attachTo: document.body },
    );
    await flushPromises();
    expect(document.body.textContent).toContain("提示内容");
    wrapper.unmount();
  });

  it("Sonner mounts the toaster host", async () => {
    const wrapper = mount(Sonner, {
      props: { theme: "light", position: "top-center" },
      attachTo: document.body,
    });
    await flushPromises();
    expect(document.body.querySelector("[data-sonner-toaster]")).not.toBeNull();
    wrapper.unmount();
  });

  it("keeps the unpositioned vue-sonner host section out of the parent layout flow", () => {
    // vue-sonner renders a plain <section> around the fixed-position <ol>; when
    // the host lands in a grid/flex content area that section becomes a layout
    // item and reserves a blank block. jsdom cannot compute this, so assert the
    // out-of-flow contract in the wrapper's own styles.
    const source = readFileSync("src/ui/sonner/Sonner.vue", "utf8");
    // The fixed host forms a stacking context, so it must itself carry a
    // top-level z-index or the app header (z-index 20) paints over toasts.
    expect(source).toMatch(
      /section:has\(>\s*\[data-sonner-toaster\]\)\s*\{[^}]*position:\s*fixed[^}]*z-index:\s*\d+/,
    );
  });

  it("Avatar image and Card description/footer render", () => {
    const avatar = mount({
      components: { Avatar, AvatarImage, AvatarFallback },
      template: `<Avatar><AvatarImage src="/avatar.png" alt="头像" /><AvatarFallback>EA</AvatarFallback></Avatar>`,
    });
    expect(avatar.find("img").exists()).toBe(true);
    avatar.unmount();

    const card = mount({
      components: { Card, CardDescription, CardContent, CardFooter },
      template: `
          <Card>
            <CardDescription>卡片说明</CardDescription>
            <CardContent>正文</CardContent>
            <CardFooter>页脚</CardFooter>
          </Card>`,
    });
    expect(card.text()).toContain("卡片说明");
    expect(card.text()).toContain("页脚");
    card.unmount();
  });

  it("Select group, label and separator render inside the content", async () => {
    const wrapper = mount(
      {
        components: {
          Select,
          SelectTrigger,
          SelectValue,
          SelectContent,
          SelectGroup,
          SelectLabel,
          SelectItem,
          SelectSeparator,
        },
        setup: () => ({ value: ref("a"), open: ref(true) }),
        template: `
          <Select v-model="value" v-model:open="open">
            <SelectTrigger><SelectValue placeholder="请选择" /></SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>分组</SelectLabel>
                <SelectItem value="a">工程</SelectItem>
                <SelectSeparator />
                <SelectItem value="b">文档</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>`,
      },
      { attachTo: document.body },
    );
    await flushPromises();
    expect(document.body.textContent).toContain("分组");
    expect(document.body.textContent).toContain("文档");
    wrapper.unmount();
  });
});
