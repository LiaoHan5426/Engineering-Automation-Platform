/**
 * Mount the files page or a preview's navigator over a real store instance,
 * a real face, and a scripted listing.
 *
 * Unused Factory framework props throw if called. The row the navigator
 * measures reports a width the spec sets, because jsdom lays nothing out.
 */
import { h as vueH, Fragment, computed, reactive, toValue, type Ref, type VNodeChild } from "vue";
import { bindSnapshotSelector } from "@deepseek-ai/dsh-client-test-runtime";
import { useObservableSelector } from "@deepseek-ai/dsh-client-ui-primitives/client";
import { createSnapshotStore } from "@deepseek-ai/dsh-client-store";
import { render } from "../../../test-support/client-runtime/src/vue-test.ts";
import type { RenderResult } from "../../../test-support/client-runtime/src/vue-test.ts";
import { onTestFinished, vi, type Mock } from "vite-plus/test";
import type { SessionListState } from "@deepseek-ai/dsh-api-session-controller/client";
import { contextMenuHook, makeTranslate, responsiveHooks, themeHooks } from "@deepseek-ai/dsh-client-test-runtime";
import type { SessionId } from "@deepseek-ai/dsh-session/types";
import type {
  SidebarRightTabActions,
  SidebarRightTabInfo,
} from "@deepseek-ai/dsh-client-ui-sidebar-right-vue/client";
import { TreeFixture } from "./tree-fixture.client.tsx";
import type { FileTreeInput } from "../src/client/FileTree.tsx";
import type { FactoryComponentPropsOf } from "@deepseek-ai/dsh-client-ui-slots/client";
import type { PaneId, TabId } from "@deepseek-ai/dsh-client-ui-dockkit/client";
import { filesFace } from "../src/client/face.ts";
import type { FilesInjected } from "../src/client/face.ts";
import { FileNavigator } from "../src/client/FileNavigator.tsx";
import { FilesBody } from "../src/client/FilesBody.tsx";
import type { FilesBodyProps } from "../src/client/FilesBody.tsx";
import { NavigatorToggle } from "../src/client/NavigatorToggle.tsx";
import { zh } from "../src/client/locales.ts";
import type { WorkspaceSearchPreferenceBook } from "../src/client/search-preferences.ts";
import { createFilesStore } from "../src/client/store.ts";
import type { FilesStoreInstance } from "../src/client/store.ts";
import { scriptedList } from "./scripted-list.client.ts";
import type { ScriptedList } from "./scripted-list.client.ts";
import { memoryBook, scriptedSearch, type ScriptedSearch } from "./search-fixture.client.ts";
export const SESSION = "s-test" as SessionId;
export const ROOT = "/work/app";
export const TAB = "tab-1" as TabId;
export const PANE = "pane-1" as PaneId;
/** Test-local selector hook over a framework-neutral store instance. */
const hookOf = bindSnapshotSelector;
/** The owner's tab actions as recording mocks. */
interface MockedTabActions {
  readonly bindCommands: Mock<SidebarRightTabActions["bindCommands"]>;
  readonly openResource: Mock<SidebarRightTabActions["openResource"]>;
  readonly openTab: Mock<SidebarRightTabActions["openTab"]>;
  readonly close: Mock<SidebarRightTabActions["close"]>;
}
/** What the tab and its pane look like to the components; a spec may change it and rerender. */
export interface Placement {
  /** Remove the committed tab before Vue tears down its drawing. */
  committed?: boolean;
  /** A retained tab can move to a different pane without remounting. */
  paneId?: PaneId;
  contentId: string;
  isFloating?: boolean;
  /** The tab drawing; a spec changes it, with `signal`, to replace the tab in the same pane. */
  tabId: TabId;
  /** The drawing tab's lifetime. */
  signal: AbortSignal;
  refreshShortcut?: SidebarRightTabInfo["tab"]["refreshShortcut"];
  /** The session's working directory as `useSessions` reports it; `null` for a session without one. */
  cwd: string | null;
}
/** What a spec holds after mounting: the rendered view and every hand on the tree. */
export interface Mounted {
  readonly shared: ReturnType<typeof harness>["shared"];
  readonly view: RenderResult;
  readonly instance: FilesStoreInstance;
  readonly script: ScriptedList;
  /** The search the face calls; it matches nothing until a spec gives it matches. */
  readonly search: ScriptedSearch["search"];
  /** That search's script: the searches it started, and how it answers later ones. */
  readonly searches: ScriptedSearch;
  /** The search preferences of every workspace, which another mount may share. */
  readonly book: WorkspaceSearchPreferenceBook;
  readonly face: FilesInjected;
  /** The first tab's lifetime. */
  readonly controller: AbortController;
  /** Whether a registered tab type opens files; `set` it and every drawing hears it. */
  readonly viewers: {
    readonly set: (open: boolean) => void;
  };
  readonly tabActions: MockedTabActions;
  readonly onOpen: Mock<(address: string) => void>;
  /** The tab's address and the pane's presentation, read on every render. */
  readonly placement: Placement;
  /** The width the navigator's row reports. */
  readonly row: ReturnType<typeof measureRows>["row"];
  /** Resolves the measured row source whenever its committed pane binding changes. */
  readonly rowWidthSource: ReturnType<typeof harness>["rowWidthSource"];
  /** The fullscreen media query, notified independently of row measurements. */
  readonly viewport: ReturnType<typeof measureRows>["viewport"];
  /** Whether a navigator that can draw a tree has the face placed beside a tab's content. */
  readonly beside: (tabId: TabId) => boolean;
  /** Render again in place, after changing `placement` or `row`. */
  readonly rerender: () => Promise<void>;
  /** Render a fresh drawing over the same store and face, as a tab switch remounts it. */
  readonly remount: () => RenderResult;
}
/** One store instance, one face, one owner share. */
function harness(
  placement: Placement,
  controller: AbortController,
  book: WorkspaceSearchPreferenceBook,
) {
  const instance = createFilesStore().create();
  const script = scriptedList();
  const searches = scriptedSearch();
  const search = searches.search;
  // Whether some tab type opens files: one predicate per answer, as registrations change it.
  const listeners = new Set<() => void>();
  let check = (_address: string): boolean => true;
  const viewers = {
    set: (open: boolean): void => {
      check = () => open;
      for (const listener of listeners) listener();
    },
  };
  const canOpen = {
    getSnapshot: () => check,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  // The owner's count of drawings that placed the face beside each tab.
  const placed = new Map<TabId, number>();
  const navigation = createSnapshotStore({
    address: placement.contentId,
    params: undefined,
    revision: 0,
  });
  const face = filesFace(
    script.list,
    script.watch,
    canOpen,
    () => navigation,
    search,
    book,
  )(SESSION, instance, (tabId) => {
    placed.set(tabId, (placed.get(tabId) ?? 0) + 1);
    return () => {
      placed.set(tabId, placed.get(tabId)! - 1);
    };
  });
  const beside = (tabId: TabId): boolean => (placed.get(tabId) ?? 0) > 0;
  onTestFinished(async () => {
    controller.abort();
    await script.dispose();
  });
  const tabActions: MockedTabActions = {
    bindCommands: vi.fn(() => vi.fn()),
    openResource: vi.fn<SidebarRightTabActions["openResource"]>(),
    openTab: vi.fn<SidebarRightTabActions["openTab"]>(),
    close: vi.fn<SidebarRightTabActions["close"]>(),
  };
  const sessionsAt = (cwd: string | null): SessionListState =>
    ({
      byId:
        cwd === null
          ? {}
          : {
              [SESSION]: {
                cwd,
              },
            },
    }) as unknown as SessionListState;
  const useTabInfo = () =>
    computed<SidebarRightTabInfo>(() => {
      if (placement.committed === false) throw new Error("tab is no longer committed");
      return {
        sidebar: { expanded: true, fullscreen: false },
        panel: { id: placement.paneId ?? PANE, isFloating: placement.isFloating ?? false },
        tab: {
          id: placement.tabId,
          kind: "files",
          contentId: placement.contentId,
          title: zh["type.label"],
          visible: true,
          navigation: { address: placement.contentId, params: undefined, revision: 1 },
          signal: placement.signal,
          actions: tabActions,
          refreshShortcut: placement.refreshShortcut,
        },
      };
    });
  const { hooks, keyedHooks, ...members } = face;
  const rowWidthSource = vi.fn(keyedHooks.rowWidth);
  const t = makeTranslate(zh);
  const onOpen = vi.fn<(address: string) => void>();
  const openMenu = vi.fn<(payload: object, position?: object) => void>();
  const shared = {
    onOpen,
    useTabInfo,
    renderSlot: () => null,
    openMenu,
    useContextMenu: contextMenuHook(openMenu),
    renderFactorySlot: (name: string, input: object) =>
      name === "sidebar.files.tree"
        ? vueH(TreeFixture, {
            ...(input as FileTreeInput),
            t: t,
          })
        : null,
    sessionId: SESSION,
    useSessions: (<S,>(sel: (s: SessionListState) => S = ((v: SessionListState) => v) as never) =>
      computed(() => sel(sessionsAt(placement.cwd)))) as never,
    useStore: hookOf(instance),
    actions: instance.actions,
    ...members,
    useRowWidth: (paneId: string | Readonly<Ref<string | undefined>>) =>
      useObservableSelector(
        () => (toValue(paneId) === undefined ? undefined : rowWidthSource(toValue(paneId)!)),
        () => (value) => value,
      ),
    useCanOpen: hookOf(hooks.canOpen),
    useSearchPreferences: (cwd: string | Readonly<Ref<string | undefined>>) =>
      useObservableSelector(
        () =>
          toValue(cwd) === undefined ? undefined : keyedHooks.searchPreferences(toValue(cwd)!),
        () => (value) => value,
      ),
    t,
  };
  return {
    instance,
    script,
    search,
    searches,
    book,
    face,
    controller,
    viewers,
    tabActions,
    onOpen,
    beside,
    shared,
    rowWidthSource,
  };
}
/**
 * Report the spec's row width for the rows a navigator measures: the
 * preview's row this harness draws, and the files page's content row.
 * @param recordObservers - capture navigator notifications; page specs may provide their own observers.
 * @returns independently controlled row measurements and fullscreen media changes.
 */
function measureRows(recordObservers: boolean) {
  const callbacks = new Set<() => void>();
  class RecordingResizeObserver implements ResizeObserver {
    private readonly report: () => void;
    constructor(callback: ResizeObserverCallback) {
      this.report = () => {
        callback([], this);
      };
      callbacks.add(this.report);
    }
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {
      callbacks.delete(this.report);
    }
  }
  const row = {
    width: 900,
    observers: callbacks,
    report(width: number): void {
      row.width = width;
      for (const callback of callbacks) callback();
    },
  };
  const viewport = Object.assign(new EventTarget(), {
    matches: false,
    report(matches: boolean): void {
      viewport.matches = matches;
      viewport.dispatchEvent(new Event("change"));
    },
  });
  if (recordObservers) {
    vi.stubGlobal("ResizeObserver", RecordingResizeObserver);
    vi.stubGlobal("matchMedia", () => viewport);
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
  }
  // jsdom lays nothing out, so every other box is empty as it would be anyway.
  const spy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    const width = this.matches("[data-test-row], [data-files-content]") ? row.width : 0;
    return {
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      bottom: 0,
      right: width,
      width,
      height: 0,
      toJSON: () => ({}),
    };
  });
  onTestFinished(() => {
    spy.mockRestore();
  });
  return { row, viewport };
}
function unusedFrameworkProp(): never {
  throw new Error("Unexpected Factory framework prop call");
}
const unusedFactoryProps = {
  useFactorySlot: unusedFrameworkProp,
  useSession: unusedFrameworkProp,
  useProjection: unusedFrameworkProp,
  ...responsiveHooks(),
  ...themeHooks(),
  useAccess: unusedFrameworkProp,
  useSessionRetainInfo: unusedFrameworkProp,
  useSessionAccess: unusedFrameworkProp,
  useWorkspaces: unusedFrameworkProp,
  useWorkspaceAccess: unusedFrameworkProp,
  useRemoteAccess: unusedFrameworkProp,
  usePanelInfo: unusedFrameworkProp,
  useResource: unusedFrameworkProp,
  useConversation: unusedFrameworkProp,
  useInput: unusedFrameworkProp,
  useChat: unusedFrameworkProp,
  inputActions: {
    insertQuote: unusedFrameworkProp,
    captureInsertion: unusedFrameworkProp,
    insertText: unusedFrameworkProp,
    setDraft: unusedFrameworkProp,
    persistDraft: unusedFrameworkProp,
    addAttachments: unusedFrameworkProp,
    removeAttachment: unusedFrameworkProp,
    pruneAttachments: unusedFrameworkProp,
    submit: unusedFrameworkProp,
  },
};
type NavigatorProps = FactoryComponentPropsOf<"sidebar.files.navigator">;
/**
 * Complete the shared Factory props without the occurrence's `page` input.
 * @param shared - the harness's typed data, hooks, actions, and copy.
 * @returns props shared by the navigator and its toggle.
 */
function factoryProps(shared: Omit<NavigatorProps, keyof typeof unusedFactoryProps | "page">) {
  return { ...unusedFactoryProps, ...shared } satisfies Omit<NavigatorProps, "page">;
}
/**
 * The framework-injected kit the files page receives, of which it reads only
 * the part `harness` builds.
 * @param shared - the harness props with the page's Factory renderer.
 * @returns the page's declared props.
 */
function bodyProps(shared: object): FilesBodyProps {
  return shared as unknown as FilesBodyProps;
}
/**
 * Mount one drawing and wire its rerender and remount.
 * @param placement - the tab's address, the pane's presentation, and the session's working directory.
 * @param draw - the drawing over the shared props.
 * @param recordObservers - capture navigator measurement notifications.
 * @param book - the search preferences, shared with another mount when given.
 * @returns the mounted hands.
 */
function mount(
  given: Omit<Placement, "tabId" | "signal">,
  draw: (shared: ReturnType<typeof harness>["shared"]) => VNodeChild,
  recordObservers = false,
  book: WorkspaceSearchPreferenceBook = memoryBook(),
): Mounted {
  const controller = new AbortController();
  const placement: Placement = reactive({ ...given, tabId: TAB, signal: controller.signal });
  const { shared, ...hands } = harness(placement, controller, book);
  const { row, viewport } = measureRows(recordObservers);
  const element = (): VNodeChild =>
    vueH(
      "div",
      {
        "data-test-row": true,
      },
      [draw(shared)],
    );
  const view = render(element());
  return {
    ...hands,
    shared,
    view,
    placement,
    row,
    viewport,
    rerender: () => view.rerender(element()),
    remount: () => render(element()),
  };
}
/**
 * Mount the `files` page, whose Factory slot draws the real navigator.
 * @param cwd - the session's working directory; `null` for a session without one.
 * @param placement - the pane's presentation and the tab's refresh binding.
 * @returns the mounted hands.
 */
export function mountBody(cwd: string | null = ROOT, placement: Partial<Placement> = {}): Mounted {
  return mount({ contentId: "sidebar://files", ...placement, cwd }, (shared) => {
    // The Factory occurrence receives the same store and face as the page.
    const renderFactorySlot = (
      name: string,
      input: Pick<NavigatorProps, "useTabInfo" | "page" | "onOpen">,
    ): VNodeChild =>
      name === "sidebar.files.navigator"
        ? vueH(FileNavigator, {
            ...factoryProps(shared),
            ...input,
          })
        : null;
    return vueH(FilesBody, {
      ...bodyProps({ ...shared, renderFactorySlot }),
    });
  });
}
/**
 * Mount a preview's navigator and its toggle, as the document preview renders their Factories.
 * @param contentId - the previewed file's address.
 * @param placement - the pane's presentation.
 * @param cwd - the session's working directory; `null` for a session without one.
 * @param book - the search preferences, shared with another mount when given.
 * @returns the mounted hands.
 */
export function mountNavigator(
  contentId: string,
  placement: Partial<Placement> = {},
  cwd: string | null = ROOT,
  book?: WorkspaceSearchPreferenceBook,
): Mounted {
  return mount(
    { contentId, ...placement, cwd },
    (shared) =>
      vueH(Fragment, null, [
        vueH(NavigatorToggle, {
          ...factoryProps(shared),
        }),
        vueH(
          "div",
          {
            style: { display: "contents" },
          },
          [
            vueH(FileNavigator, {
              ...factoryProps(shared),
              page: false,
            }),
          ],
        ),
      ]),
    true,
    book,
  );
}
