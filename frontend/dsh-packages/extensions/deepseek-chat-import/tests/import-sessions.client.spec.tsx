// @vitest-environment jsdom
import { h as vueH, computed } from "vue";
import {
  allowAllAccess,
  contextMenuHook,
  makeTranslate,
  responsiveHooks,
  themeHooks,
} from "@deepseek-ai/dsh-client-test-runtime";
import { act, cleanup, fireEvent, render } from "./vue-render.client.ts";
import { within } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type {
  SessionListState,
  SessionSummary,
} from "@deepseek-ai/dsh-api-session-controller/client";
import type {
  WorkspaceId,
  WorkspaceSnapshot,
} from "@deepseek-ai/dsh-api-workspace-controller/client";
import type { GlobalStandardProps, PropsRenderFactories, SnapshotSelectorHook } from "@deepseek-ai/dsh-client-ui-slots/client";
import type { SessionId } from "@deepseek-ai/dsh-session/types";
import type { WorkspacePickerInput } from "@deepseek-ai/dsh-client-ui-workspace-vue/client";
import { ImportSessionsRow } from "../src/client/ImportSessions.tsx";
import type {
  DeepseekChatImportOutcome,
  ImportSessionsRowProps,
} from "../src/client/ImportSessions.tsx";
import type { ImportProgress } from "../src/client/upload.ts";
import { en } from "../src/client/locales.ts";
import type { DeepseekChatImportResult } from "../src/types.ts";
const unused = (): never => {
  throw new Error("the import action reads no other Session hooks");
};
const W1 = "w1" as WorkspaceId;
const W2 = "w2" as WorkspaceId;
const sid = (id: string) => id as SessionId;
/** Selector hook over one fixed snapshot, as the renderer binds a standard source. */
function hook<T>(snapshot: T): SnapshotSelectorHook<T> {
  return ((selector: (state: T) => unknown = (state) => state) =>
    computed(() => selector(snapshot))) as SnapshotSelectorHook<T>;
}
const view = (id: string, title: string, sessionIds: SessionId[]) => ({
  workspaceId: id as WorkspaceId,
  title,
  path: `/home/a/${title}`,
  sessionIds,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
});
const workspaces: WorkspaceSnapshot = {
  items: [view("w1", "project-one", [sid("s-current")]), view("w2", "project-two", [])],
  archivedSessionIds: [],
  pinnedSessionIds: [],
  state: "idle",
  phase: "ready",
  error: null,
};
function sessions(current: string): SessionListState {
  const summary = (id: string, mainView: boolean): SessionSummary => ({
    id: sid(id),
    displayTitle: id,
    running: false,
    blank: false,
    updatedAt: 1,
    retainedBy: mainView ? { mainView: 1 } : {},
  });
  return {
    ids: [sid("other"), sid(current)],
    byId: { [sid("other")]: summary("other", false), [sid(current)]: summary(current, true) },
    phase: "ready",
    projectionsBySession: {},
  };
}
const RESULT: DeepseekChatImportResult = {
  workspaceId: W2,
  workspacePath: "/home/a/project-two",
  sessionIds: ["s1", "s2"],
  conversationCount: 4,
  omittedByLimit: 1,
  skipped: [{ conversationId: "c4", title: null, reason: "conversation has no messages" }],
};
type ImportArchive = ImportSessionsRowProps["importArchive"];
function bench(
  options: {
    allowed?: boolean;
    current?: string;
    importArchive?: ImportArchive;
  } = {},
) {
  let picker: WorkspacePickerInput | undefined;
  const renderFactorySlot: PropsRenderFactories["renderFactorySlot"] = (name, input) => {
    if (name !== "workspace.picker") throw new Error(`Unexpected Factory: ${name}`);
    const occurrence = input as WorkspacePickerInput;
    picker = occurrence;
    return occurrence.open ? vueH("div", { role: "menu", "aria-label": "workspace menu" }) : null;
  };
  const useRemoteAccess = vi.fn(
    () => ({ value: options.allowed ?? true }),
  ) as unknown as GlobalStandardProps["useRemoteAccess"];
  const standard: GlobalStandardProps = {
    useSessions: hook(sessions(options.current ?? "s-current")),
    useSessionRetainInfo: unused,
    usePanelInfo: unused,
    useResource: unused,
    useContextMenu: contextMenuHook(),
    useWorkspaces: hook(workspaces),
    ...allowAllAccess,
    ...responsiveHooks(),
    ...themeHooks(),
    useRemoteAccess,
  };
  const importArchive = options.importArchive ?? vi.fn<ImportArchive>();
  const reportError = vi.fn<(text: string) => void>();
  const props: ImportSessionsRowProps = {
    ...standard,
    readHostLimits: vi.fn(async () => null),
    loadAccount: vi.fn(async () => null),
    reportError,
    signIn: vi.fn(),
    formatTime: () => "",
    importAccount: vi.fn(),
    importArchive,
    useAccountSource: hook({ offered: false, signedIn: false, canSignIn: false, revision: 0 }),
    renderFactorySlot,
    t: makeTranslate(en),
  };
  const rendered = render(vueH(ImportSessionsRow, { ...props }));
  return {
    view: rendered,
    useRemoteAccess,
    importArchive,
    reportError,
    picker: () => {
      if (picker === undefined) throw new Error("workspace picker not rendered");
      return picker;
    },
  };
}
async function open(view: ReturnType<typeof render>) {
  await fireEvent.click(view.getByRole("button", { name: "Import" }));
  return await view.findByRole("dialog", { name: "Import DeepSeek chats" });
}
function dialogImportButton(dialog: HTMLElement) {
  return within(dialog).getByRole("button", { name: "Import" });
}
async function choose(
  view: ReturnType<typeof render>,
  file = new File([new Uint8Array(2048)], "deepseek_data-2026-11-11.zip", {
    type: "application/zip",
  }),
) {
  const input = view.getByLabelText("Export file") as HTMLInputElement;
  await fireEvent.change(input, { target: { files: [file] } });
  return file;
}
afterEach(cleanup);
describe("ImportSessionsRow", () => {
  it("renders nothing for a Peer without import access", () => {
    const { view, useRemoteAccess } = bench({ allowed: false });
    expect(view.queryByRole("button", { name: "Import" })).toBeNull();
    expect(view.queryByRole("dialog")).toBeNull();
    expect(useRemoteAccess).toHaveBeenCalledWith("deepseekChatImport/limits");
  });
  it("renders the row content before its trigger", () => {
    const { view } = bench();
    const title = view.getByText("Import DeepSeek chats");
    const trigger = view.getByRole("button", { name: "Import" });
    expect(title.compareDocumentPosition(trigger) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });
  it("uploads the chosen file into the chosen workspace and summarizes the result", async () => {
    const pending = Promise.withResolvers<DeepseekChatImportOutcome>();
    let report: ((progress: ImportProgress) => void) | undefined;
    const importArchive = vi.fn<ImportArchive>((_file, _workspace, onProgress) => {
      report = onProgress;
      return pending.promise;
    });
    const { view, picker } = bench({ importArchive });
    const dialog = await open(view);
    const submit = dialogImportButton(dialog);
    expect(submit).toHaveProperty("disabled", true);
    // The current Session's workspace is preselected.
    expect(view.getByRole("button", { name: /project-one/ })).toBeTruthy();
    expect(picker()).toMatchObject({ open: false, selectedId: W1 });
    expect(submit).toHaveProperty("disabled", true);
    const file = await choose(view);
    expect(dialog.textContent).toContain("deepseek_data-2026-11-11.zip");
    expect(dialog.textContent).toContain("2.0KB");
    expect(view.getByRole("button", { name: "Change" })).toBeTruthy();
    await fireEvent.click(view.getByRole("button", { name: /project-one/ }));
    expect(picker().open).toBe(true);
    expect(view.getByRole("menu", { name: "workspace menu" })).toBeTruthy();
    await act(() => {
      picker().onPick(W2);
    });
    expect(picker()).toMatchObject({ open: false, selectedId: W2 });
    expect(view.getByRole("button", { name: /project-two/ })).toBeTruthy();
    await fireEvent.click(dialogImportButton(dialog));
    expect(importArchive).toHaveBeenCalledWith(
      file,
      W2,
      expect.any(Function),
      expect.any(AbortSignal),
    );
    expect(view.getByRole("status").textContent).toBe("Uploading 0%");
    const bar = () => view.getByRole("progressbar");
    await act(() => {
      report?.({ phase: "uploading", fraction: 0.375 });
    });
    expect(view.getByRole("status").textContent).toBe("Uploading 37%");
    expect([
      bar().getAttribute("aria-valuenow"),
      bar().getAttribute("aria-valuemax"),
      bar().getAttribute("aria-label"),
    ]).toEqual(["0.375", "1", "Uploading 37%"]);
    await act(() => {
      report?.({ phase: "reading" });
    });
    expect(view.getByRole("status").textContent).toBe("Importing…");
    expect(bar().hasAttribute("aria-valuenow")).toBe(false);
    await act(() => {
      report?.({ phase: "importing", done: 1, total: 3 });
    });
    expect(view.getByRole("status").textContent).toBe("Importing 1/3");
    expect([bar().getAttribute("aria-valuenow"), bar().getAttribute("aria-valuemax")]).toEqual([
      "1",
      "3",
    ]);
    await act(async () => {
      pending.resolve({ ok: true, result: RESULT });
    });
    expect(view.queryByRole("progressbar")).toBeNull();
    expect(view.getByRole("status").textContent).toBe(
      [
        "Imported 2 sessions into project-two.",
        "1 conversation could not be imported.",
        "1 older conversation exceeded the import limit and was not imported.",
      ].join(""),
    );
    await fireEvent.click(view.getByRole("button", { name: "Done" }));
    expect(view.queryByRole("dialog")).toBeNull();
  });
  it("chooses plural forms by count", async () => {
    const skip = { conversationId: "c", title: null, reason: "conversation has no messages" };
    const importArchive = vi.fn(() =>
      Promise.resolve<DeepseekChatImportOutcome>({
        ok: true,
        result: { ...RESULT, sessionIds: ["s1"], omittedByLimit: 2, skipped: [skip, skip] },
      }),
    );
    const { view } = bench({ importArchive });
    const dialog = await open(view);
    await choose(view);
    await act(async () => {
      await fireEvent.click(dialogImportButton(dialog));
    });
    expect(view.getByRole("status").textContent).toBe(
      [
        "Imported 1 session into project-one.",
        "2 conversations could not be imported.",
        "2 older conversations exceeded the import limit and were not imported.",
      ].join(""),
    );
  });
  it("shows a thrown import error and ignores one after the dialog closed", async () => {
    const importArchive = vi
      .fn<ImportArchive>()
      .mockRejectedValueOnce(new Error("limits unavailable"))
      .mockRejectedValueOnce("offline");
    const { view, reportError } = bench({ importArchive });
    const dialog = await open(view);
    await choose(view);
    await act(async () => {
      await fireEvent.click(dialogImportButton(dialog));
    });
    expect(reportError).toHaveBeenLastCalledWith("Import failed: limits unavailable");
    await act(async () => {
      await fireEvent.click(dialogImportButton(dialog));
    });
    expect(reportError).toHaveBeenLastCalledWith("Import failed: offline");
    const pending = Promise.withResolvers<DeepseekChatImportOutcome>();
    importArchive.mockReturnValueOnce(pending.promise);
    await fireEvent.click(dialogImportButton(dialog));
    await fireEvent.click(view.getByRole("button", { name: "Cancel" }));
    await act(async () => {
      pending.reject(new Error("aborted"));
    });
    expect(reportError).toHaveBeenCalledTimes(2);
    expect(view.queryByRole("dialog")).toBeNull();
  });
  it("omits empty summary lines and toggles and closes the workspace menu", async () => {
    const importArchive = vi.fn(() =>
      Promise.resolve<DeepseekChatImportOutcome>({
        ok: true,
        result: { ...RESULT, omittedByLimit: 0, skipped: [] },
      }),
    );
    const { view, picker } = bench({ importArchive });
    const dialog = await open(view);
    await fireEvent.click(view.getByRole("button", { name: /project-one/ }));
    await fireEvent.click(view.getByRole("button", { name: /project-one/ }));
    expect(picker().open).toBe(false);
    await fireEvent.click(view.getByRole("button", { name: /project-one/ }));
    await act(() => {
      picker().onClose();
    });
    expect(picker().open).toBe(false);
    await choose(view);
    await act(async () => {
      await fireEvent.click(dialogImportButton(dialog));
    });
    expect(view.getByRole("status").textContent).toBe(
      "Imported 2 sessions into project-one.",
    );
  });
  it("starts without a workspace when the current Session belongs to none", async () => {
    const { view, picker } = bench({ current: "loose" });
    const dialog = await open(view);
    expect(view.getByRole("button", { name: /Choose workspace/ })).toBeTruthy();
    expect(picker().selectedId).toBeUndefined();
    await choose(view);
    expect(dialogImportButton(dialog)).toHaveProperty("disabled", true);
  });
  it("opens the browser file chooser and ignores an empty selection", async () => {
    const { view } = bench();
    await open(view);
    const input = view.getByLabelText("Export file") as HTMLInputElement;
    const click = vi.spyOn(input, "click");
    await fireEvent.click(
      view.getByRole("button", { name: /Drop a ZIP file here, or click to choose/ }),
    );
    expect(click).toHaveBeenCalledOnce();
    expect(input.accept).toBe(".zip,application/zip");
    await fireEvent.change(input, { target: { files: [] } });
    expect(
      view.getByRole("button", { name: /Drop a ZIP file here, or click to choose/ }),
    ).toBeTruthy();
  });
  it.each([
    [
      { reason: "too-large", limit: 512 * 1024 * 1024 },
      "The file is too large: the limit is 512MB.",
    ],
    // A Host failure knows its own limit, so its message is shown instead of the pre-check one.
    [{ reason: "too-large" }, "gateway closed"],
    [{ reason: "unreadable-archive" }, "The file is not a readable ZIP archive."],
    [{ reason: "missing-manifest" }, "This is not a DeepSeek export: manifest.json is missing."],
    [
      { reason: "missing-index" },
      "This is not a DeepSeek export: chat_session_index.json is missing or unreadable.",
    ],
    [{ reason: "unsupported-version" }, "This export format version is not supported."],
    [{ reason: "no-conversations" }, "The export contains no conversations that can be imported."],
    [
      { reason: "workspace-not-found" },
      "The chosen workspace no longer exists. Choose another one.",
    ],
    [{ reason: "busy" }, "Another import is running. Try again later."],
    [{ reason: "upload-failed" }, "Upload failed: gateway closed"],
    [{ reason: "unknown" }, "Import failed: gateway closed"],
  ] as const)("explains a %o failure and clears it on a new choice", async (failure, text) => {
    const importArchive = vi.fn(() =>
      Promise.resolve<DeepseekChatImportOutcome>({
        ok: false,
        message: "gateway closed",
        ...failure,
      }),
    );
    const { view, picker, reportError } = bench({ importArchive });
    const dialog = await open(view);
    await choose(view);
    await act(async () => {
      await fireEvent.click(dialogImportButton(dialog));
    });
    expect(reportError).toHaveBeenLastCalledWith(text);
    expect(dialogImportButton(dialog)).toHaveProperty("disabled", false);
    await choose(view);
    await act(async () => {
      await fireEvent.click(dialogImportButton(dialog));
    });
    await act(() => {
      picker().onPick(W2);
    });
    expect(reportError).toHaveBeenCalledTimes(2);
  });
  it("aborts the running import when the dialog closes and ignores its late progress and outcome", async () => {
    const pending = Promise.withResolvers<DeepseekChatImportOutcome>();
    let report: ((progress: ImportProgress) => void) | undefined;
    const importArchive = vi.fn<ImportArchive>((_file, _workspace, onProgress) => {
      report = onProgress;
      return pending.promise;
    });
    const { view } = bench({ importArchive });
    const dialog = await open(view);
    await choose(view);
    await fireEvent.click(dialogImportButton(dialog));
    await fireEvent.click(view.getByRole("button", { name: "Cancel" }));
    expect(importArchive.mock.calls[0]?.[3].aborted).toBe(true);
    await act(() => {
      report?.({ phase: "importing", done: 1, total: 2 });
    });
    await act(async () => {
      pending.resolve({ ok: true, result: RESULT });
    });
    expect(view.queryByRole("dialog")).toBeNull();
  });
  it("aborts the running import when the action unmounts", async () => {
    const importArchive = vi.fn<ImportArchive>(() => new Promise(() => {}));
    const { view } = bench({ importArchive });
    const dialog = await open(view);
    await choose(view);
    await fireEvent.click(dialogImportButton(dialog));
    view.unmount();
    expect(importArchive.mock.calls[0]?.[3].aborted).toBe(true);
  });
});
