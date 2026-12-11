// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { describe, expect, it } from "vite-plus/test";
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtStep,
  Confirmation,
  ConfirmationAccepted,
  ConfirmationAction,
  ConfirmationActions,
  ConfirmationRejected,
  ConfirmationRequest,
  ConfirmationTitle,
  Context,
  ContextContent,
  ContextContentBody,
  ContextContentHeader,
  ContextTrigger,
  ContextUsageItem,
  FileTree,
  FileTreeFile,
  FileTreeFolder,
  MetricChart,
  ModelSelector,
  ModelSelectorContent,
  ModelSelectorItem,
  ModelSelectorList,
  ModelSelectorName,
  ModelSelectorTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  PromptInput,
  PromptInputSubmit,
  PromptInputTextarea,
  Queue,
  QueueItem,
  Reasoning,
  ReasoningContent,
  ReasoningTrigger,
  Shimmer,
  Source,
  Sources,
  SourcesContent,
  SourcesTrigger,
  Spinner,
  StackTrace,
  Subagent,
  Suggestion,
  Suggestions,
  Task,
  TaskContent,
  TaskItem,
  TaskTrigger,
  Terminal,
  TerminalContent,
  TerminalHeader,
  Tool,
  ToolContent,
  ToolHeader,
  ToolOutput,
  Trace,
  TraceContent,
  TraceItem,
} from "../index";

describe("@eap/ui shadcn-vue Popover & composable ai-element components", () => {
  it("renders Confirmation states cleanly", async () => {
    const req = mount({
      components: {
        Confirmation,
        ConfirmationTitle,
        ConfirmationRequest,
        ConfirmationActions,
        ConfirmationAction,
      },
      template: `
        <Confirmation state="approval-requested">
          <ConfirmationTitle>需要确认</ConfirmationTitle>
          <ConfirmationRequest>
            <p>允许执行？</p>
            <ConfirmationActions>
              <ConfirmationAction>允许</ConfirmationAction>
              <ConfirmationAction variant="outline">拒绝</ConfirmationAction>
            </ConfirmationActions>
          </ConfirmationRequest>
        </Confirmation>
      `,
    });
    expect(req.text()).toContain("允许执行？");
    expect(req.findAll("button")).toHaveLength(2);
    req.unmount();

    const accepted = mount({
      components: { Confirmation, ConfirmationAccepted, ConfirmationRejected },
      template: `
        <Confirmation state="approval-responded" :approval="{ approved: true }">
          <ConfirmationAccepted>已批准</ConfirmationAccepted>
          <ConfirmationRejected>已拒绝</ConfirmationRejected>
        </Confirmation>
      `,
    });
    expect(accepted.text()).toContain("已批准");
    expect(accepted.text()).not.toContain("已拒绝");
    accepted.unmount();
  });

  it("renders composable ChainOfThought, Trace, FileTree, and MetricChart", async () => {
    const cot = mount({
      components: {
        ChainOfThought,
        ChainOfThoughtHeader,
        ChainOfThoughtContent,
        ChainOfThoughtStep,
      },
      template: `
        <ChainOfThought :default-open="true">
          <ChainOfThoughtHeader>推理步骤</ChainOfThoughtHeader>
          <ChainOfThoughtContent>
            <ChainOfThoughtStep label="步骤一" status="complete" />
          </ChainOfThoughtContent>
        </ChainOfThought>
      `,
    });
    expect(cot.text()).toContain("步骤一");
    cot.unmount();

    const trace = mount({
      components: { Trace, TraceContent, TraceItem },
      template: `
        <Trace :default-open="true">
          <TraceContent>
            <TraceItem type="tool" label="read_file" detail="ok" status="success" />
          </TraceContent>
        </Trace>
      `,
    });
    await trace.get("button").trigger("click");
    expect(trace.text()).toContain("ok");
    trace.unmount();

    const tree = mount({
      components: { FileTree, FileTreeFolder, FileTreeFile },
      template: `
        <FileTree>
          <FileTreeFolder name="src" path="src">
            <FileTreeFile name="index.ts" path="src/index.ts" />
          </FileTreeFolder>
        </FileTree>
      `,
    });
    expect(tree.text()).toContain("index.ts");
    tree.unmount();

    const chart = mount(MetricChart, {
      props: { title: "统计", series: [{ label: "成功", value: 8, tone: "success" }] },
    });
    expect(chart.text()).toContain("8");
    chart.unmount();
  });

  it("toggles reka-ui Popover, ModelSelector, and Context", async () => {
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    const pop = mount(
      {
        components: { Popover, PopoverTrigger, PopoverContent },
        template: `
          <Popover>
            <PopoverTrigger>打开</PopoverTrigger>
            <PopoverContent>内容</PopoverContent>
          </Popover>
        `,
      },
      { attachTo: document.body },
    );
    await pop.get("button").trigger("click");
    await new Promise((resolve) => setTimeout(resolve, 30));
    await nextTick();
    expect(pop.get("button").attributes("aria-expanded")).toBe("true");
    expect(document.body.textContent).toContain("内容");
    pop.unmount();

    const ms = mount({
      components: {
        ModelSelector,
        ModelSelectorTrigger,
        ModelSelectorContent,
        ModelSelectorList,
        ModelSelectorItem,
        ModelSelectorName,
      },
      template: `
        <ModelSelector>
          <ModelSelectorTrigger>Qwen3</ModelSelectorTrigger>
          <ModelSelectorContent>
            <ModelSelectorList>
              <ModelSelectorItem :selected="true"><ModelSelectorName>Qwen3</ModelSelectorName></ModelSelectorItem>
            </ModelSelectorList>
          </ModelSelectorContent>
        </ModelSelector>
      `,
    });
    expect(ms.text()).toContain("Qwen3");
    ms.unmount();

    const ctx = mount({
      components: {
        Context,
        ContextTrigger,
        ContextContent,
        ContextContentHeader,
        ContextContentBody,
        ContextUsageItem,
      },
      template: `
        <Context>
          <ContextTrigger>上下文</ContextTrigger>
          <ContextContent>
            <ContextContentHeader>详情</ContextContentHeader>
            <ContextContentBody><ContextUsageItem label="场景" value="默认" active /></ContextContentBody>
          </ContextContent>
        </Context>
      `,
    });
    expect(ctx.text()).toContain("上下文");
    ctx.unmount();
  });

  it("renders Chat/Message/Tool/PromptInput/Terminal/Queue/StackTrace", () => {
    const suite = mount({
      components: {
        PromptInput,
        PromptInputTextarea,
        PromptInputSubmit,
        Reasoning,
        ReasoningTrigger,
        ReasoningContent,
        Tool,
        ToolHeader,
        ToolContent,
        ToolOutput,
        Terminal,
        TerminalHeader,
        TerminalContent,
        Sources,
        SourcesTrigger,
        SourcesContent,
        Source,
        Task,
        TaskTrigger,
        TaskContent,
        TaskItem,
        Queue,
        QueueItem,
        StackTrace,
        Subagent,
        Suggestions,
        Suggestion,
        Spinner,
        Shimmer,
      },
      template: `
        <div>
          <PromptInput><PromptInputTextarea /><PromptInputSubmit /></PromptInput>
          <Reasoning :default-open="true"><ReasoningTrigger /><ReasoningContent>思路</ReasoningContent></Reasoning>
          <Tool :default-open="true"><ToolHeader title="read" /><ToolContent><ToolOutput output="ok" /></ToolContent></Tool>
          <Terminal><TerminalHeader>sh</TerminalHeader><TerminalContent>echo 1</TerminalContent></Terminal>
          <Sources :default-open="true"><SourcesTrigger :count="1" /><SourcesContent><Source title="doc" /></SourcesContent></Sources>
          <Task><TaskTrigger title="t" /><TaskContent><TaskItem label="i" /></TaskContent></Task>
          <Queue><QueueItem>q1</QueueItem></Queue>
          <StackTrace trace="Error: boom" :default-open="true" />
          <Subagent name="research" />
          <Suggestions><Suggestion suggestion="试运行" /></Suggestions>
          <Spinner />
          <Shimmer>加载</Shimmer>
        </div>
      `,
    });
    expect(suite.text()).toContain("echo 1");
    expect(suite.text()).toContain("试运行");
    suite.unmount();
  });
});
