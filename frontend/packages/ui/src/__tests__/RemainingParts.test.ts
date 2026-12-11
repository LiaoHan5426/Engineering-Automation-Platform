import "../env.d.ts";
import { describe, expect, it, vi } from "vite-plus/test";
import { flushPromises, mount } from "@vue/test-utils";
import { ref } from "vue";
import AiMessage from "../ai-element/message/Message.vue";
import MessageContent from "../ai-element/message/MessageContent.vue";
import MessageResponse from "../ai-element/message/MessageResponse.vue";
import Attachment from "../ai-element/attachment/Attachment.vue";
import AttachmentInfo from "../ai-element/attachment/AttachmentInfo.vue";
import AttachmentRemove from "../ai-element/attachment/AttachmentRemove.vue";
import Attachments from "../ai-element/attachment/Attachments.vue";
import Conversation from "../ai-element/conversation/Conversation.vue";
import ConversationContent from "../ai-element/conversation/ConversationContent.vue";
import ConversationEmptyState from "../ai-element/conversation/ConversationEmptyState.vue";
import AccordionList from "../components/accordion-list/AccordionList.vue";
import NavDrawer from "../components/nav-drawer/NavDrawer.vue";
import AlertDialog from "../ui/alert-dialog/AlertDialog.vue";
import AlertDialogAction from "../ui/alert-dialog/AlertDialogAction.vue";
import AlertDialogCancel from "../ui/alert-dialog/AlertDialogCancel.vue";
import AlertDialogContent from "../ui/alert-dialog/AlertDialogContent.vue";
import AlertDialogDescription from "../ui/alert-dialog/AlertDialogDescription.vue";
import AlertDialogFooter from "../ui/alert-dialog/AlertDialogFooter.vue";
import AlertDialogHeader from "../ui/alert-dialog/AlertDialogHeader.vue";
import AlertDialogTitle from "../ui/alert-dialog/AlertDialogTitle.vue";
import AlertDialogTrigger from "../ui/alert-dialog/AlertDialogTrigger.vue";
import BreadcrumbEllipsis from "../ui/breadcrumb/BreadcrumbEllipsis.vue";
import Dialog from "../ui/dialog/Dialog.vue";
import DialogTrigger from "../ui/dialog/DialogTrigger.vue";
import DropdownMenu from "../ui/dropdown-menu/DropdownMenu.vue";
import DropdownMenuGroup from "../ui/dropdown-menu/DropdownMenuGroup.vue";
import DropdownMenuLabel from "../ui/dropdown-menu/DropdownMenuLabel.vue";
import DropdownMenuSeparator from "../ui/dropdown-menu/DropdownMenuSeparator.vue";
import DropdownMenuTrigger from "../ui/dropdown-menu/DropdownMenuTrigger.vue";
import PaginationEllipsis from "../ui/pagination/PaginationEllipsis.vue";
import Popover from "../ui/popover/Popover.vue";
import PopoverTrigger from "../ui/popover/PopoverTrigger.vue";
import Select from "../ui/select/Select.vue";
import SelectTrigger from "../ui/select/SelectTrigger.vue";
import SelectValue from "../ui/select/SelectValue.vue";
import Sheet from "../ui/sheet/Sheet.vue";
import SheetTrigger from "../ui/sheet/SheetTrigger.vue";
import Tabs from "../ui/tabs/Tabs.vue";
import TabsList from "../ui/tabs/TabsList.vue";
import TabsTrigger from "../ui/tabs/TabsTrigger.vue";
import Tooltip from "../ui/tooltip/Tooltip.vue";
import TooltipProvider from "../ui/tooltip/TooltipProvider.vue";
import TooltipTrigger from "../ui/tooltip/TooltipTrigger.vue";

describe("remaining parts and uncontrolled roots", () => {
  it("AlertDialog opens and resolves through action/cancel", async () => {
    const wrapper = mount(
      {
        components: {
          AlertDialog,
          AlertDialogTrigger,
          AlertDialogContent,
          AlertDialogHeader,
          AlertDialogTitle,
          AlertDialogDescription,
          AlertDialogFooter,
          AlertDialogAction,
          AlertDialogCancel,
        },
        setup: () => ({ open: ref(false) }),
        template: `
          <AlertDialog v-model:open="open">
            <AlertDialogTrigger>删除</AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>确认删除？</AlertDialogTitle>
                <AlertDialogDescription>删除后不可恢复。</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>取消</AlertDialogCancel>
                <AlertDialogAction variant="destructive">删除</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <output>{{ open }}</output>`,
      },
      { attachTo: document.body },
    );
    const trigger = wrapper.findAll("button").find((b) => b.text() === "删除");
    await trigger?.trigger("click");
    await flushPromises();
    expect(wrapper.find("output").text()).toBe("true");
    expect(document.body.querySelector('[role="alertdialog"]')?.textContent).toContain(
      "确认删除？",
    );
    const cancel = Array.from(document.body.querySelectorAll("button")).find(
      (b) => b.textContent === "取消",
    );
    cancel?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flushPromises();
    expect(wrapper.find("output").text()).toBe("false");
    wrapper.unmount();
  });

  it("NavDrawer renders its content when open and closes via the close button", async () => {
    const wrapper = mount(
      {
        components: { NavDrawer },
        setup: () => ({ open: ref(true) }),
        template: `
          <NavDrawer v-model:open="open" title="主导航" :show-close-button="true">
            <p>导航内容</p>
          </NavDrawer>
          <output>{{ open }}</output>`,
      },
      { attachTo: document.body },
    );
    await flushPromises();
    expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain("导航内容");
    const close = document.body.querySelector<HTMLButtonElement>(".eap-sheet-close");
    close?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await flushPromises();
    expect(wrapper.find("output").text()).toBe("false");
    wrapper.unmount();
  });

  it("AiMessage, Conversation and Attachment parts render", async () => {
    const onRemove = vi.fn<() => void>();
    const wrapper = mount(
      {
        components: {
          AiMessage,
          MessageContent,
          MessageResponse,
          Conversation,
          ConversationContent,
          ConversationEmptyState,
          Attachments,
          Attachment,
          AttachmentInfo,
          AttachmentRemove,
        },
        setup: () => ({ onRemove }),
        template: `
          <Conversation>
            <ConversationContent>
              <AiMessage from="user">
                <MessageContent><MessageResponse>你好</MessageResponse></MessageContent>
              </AiMessage>
            </ConversationContent>
            <ConversationEmptyState title="暂无消息" />
          </Conversation>
          <Attachments>
            <Attachment>
              <AttachmentInfo name="方案.pdf" />
              <AttachmentRemove @click="onRemove" />
            </Attachment>
          </Attachments>`,
      },
      { attachTo: document.body },
    );
    await flushPromises();
    expect(wrapper.text()).toContain("你好");
    expect(wrapper.text()).toContain("方案.pdf");
    const remove = wrapper.findAll("button").at(-1);
    await remove?.trigger("click");
    expect(onRemove).toHaveBeenCalled();
    wrapper.unmount();
  });

  it("uncontrolled roots, menu extras and ellipsis parts render", async () => {
    const wrapper = mount(
      {
        components: {
          Dialog,
          DialogTrigger,
          Sheet,
          SheetTrigger,
          Tabs,
          TabsList,
          TabsTrigger,
          Select,
          SelectTrigger,
          SelectValue,
          DropdownMenu,
          DropdownMenuTrigger,
          DropdownMenuGroup,
          DropdownMenuLabel,
          DropdownMenuSeparator,
          Popover,
          PopoverTrigger,
          Tooltip,
          TooltipProvider,
          TooltipTrigger,
          BreadcrumbEllipsis,
          PaginationEllipsis,
          AccordionList,
        },
        template: `
          <Dialog><DialogTrigger>对话框</DialogTrigger></Dialog>
          <Sheet><SheetTrigger>抽屉</SheetTrigger></Sheet>
          <Tabs default-value="a">
            <TabsList><TabsTrigger value="a">甲</TabsTrigger></TabsList>
          </Tabs>
          <Select><SelectTrigger><SelectValue placeholder="请选择" /></SelectTrigger></Select>
          <DropdownMenu>
            <DropdownMenuTrigger>菜单</DropdownMenuTrigger>
          </DropdownMenu>
          <DropdownMenuGroup><DropdownMenuLabel>分组</DropdownMenuLabel><DropdownMenuSeparator /></DropdownMenuGroup>
          <Popover><PopoverTrigger>浮层</PopoverTrigger></Popover>
          <TooltipProvider><Tooltip><TooltipTrigger>提示</TooltipTrigger></Tooltip></TooltipProvider>
          <BreadcrumbEllipsis />
          <PaginationEllipsis />
          <AccordionList :items="[{ value: 'x', title: '组', content: '正文' }]" type="multiple" />`,
      },
      { attachTo: document.body },
    );
    await flushPromises();
    expect(wrapper.text()).toContain("对话框");
    expect(wrapper.text()).toContain("抽屉");
    expect(wrapper.text()).toContain("菜单");
    expect(wrapper.text()).toContain("组");
    wrapper.unmount();
  });
});
