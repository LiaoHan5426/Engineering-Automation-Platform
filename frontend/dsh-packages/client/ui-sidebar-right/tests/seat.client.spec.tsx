// @vitest-environment jsdom
import { h as vueH, defineComponent, ref, watchEffect } from "vue";
import { apply as applyMenus, inject as injectMenus } from "@deepseek-ai/dsh-client-ui-context-menu-vue/client";
import { syncedConfig } from "@deepseek-ai/dsh-client-test-runtime";
/** Sidebar presentation and tab subscriptions through the production slot renderer. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
declare module "@deepseek-ai/dsh-client-ui-slots/client" {
  interface SlotMap {
    "sidebar-right.test.opener": {
      kind: "single";
      scope: "session";
      owner: { armed: boolean };
    };
  }
}
import { act } from "../../../test-support/client-runtime/src/vue-test.ts";
import { fireEvent, waitFor } from "@testing-library/dom";
import { SlotTestRuntime, bindSnapshotSelector, type SlotView } from "@deepseek-ai/dsh-client-test-runtime";
import { LocaleRuntime } from "@deepseek-ai/dsh-client-locale/client";
import { createSnapshotStore } from "@deepseek-ai/dsh-client-store";
import type { ShortcutCatalogEntry, ShortcutCommandId } from "@deepseek-ai/dsh-client-shortcuts/client";
import type { PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client";
import type { MainPanelId } from "@deepseek-ai/dsh-client-ui-layout-vue/client";
import type { PaneId, SplitId, TabId } from "@deepseek-ai/dsh-client-ui-dockkit/client";
import { dockPaneIds, getPane } from "@deepseek-ai/dsh-client-ui-dockkit/client";
import type { SessionId } from "@deepseek-ai/dsh-session/types";
import { apply, inject } from "../src/client/index.ts";
import { intentsFor } from "../src/client/shell/SidebarRight.tsx";
import { registerSidebarShortcuts } from "../src/client/shortcuts.ts";
import { ShortcutRegistry } from "@deepseek-ai/dsh-client-shortcuts/src/client/registry.ts";
import type { SidebarRightTabInfo, SidebarRightTabMenuOwnerProps } from "../src/client/contract/slots.ts";
import type { createSidebarRightStore } from "../src/client/stores.ts";
declare module "@deepseek-ai/dsh-client-ui-sidebar-right-vue/client" {
    interface SidebarRightResourceParamsMap {
        test: {
            line?: number;
            x?: number;
        };
    }
}
declare module "@deepseek-ai/dsh-client-ui-slots" {
    interface SlotMap {
        /** A Conversation-column stand-in rendered before the seat, opening a resource as soon as a seat is mounted. */
        "sidebar-right.test.opener": {
            kind: "single";
            scope: "session";
            owner: {
                armed: boolean;
            };
        };
    }
}
const SESSION = "s-test" as SessionId;
const OTHER = "s-other" as SessionId;
const runtimes: SlotTestRuntime[] = [];
let getAnimationsDescriptor: PropertyDescriptor | undefined;
beforeEach(() => {
    getAnimationsDescriptor = Object.getOwnPropertyDescriptor(Element.prototype, "getAnimations");
    Object.defineProperty(Element.prototype, "getAnimations", {
        configurable: true,
        writable: true,
        value: () => []
    });
});
afterEach(async () => {
    try {
        for (const runtime of runtimes.splice(0))
            await runtime.dispose();
    }
    finally {
        vi.restoreAllMocks();
        if (getAnimationsDescriptor === undefined)
            Reflect.deleteProperty(Element.prototype, "getAnimations");
        else
            Object.defineProperty(Element.prototype, "getAnimations", getAnimationsDescriptor);
    }
});
/** Browser-owned animation completion controlled independently of the test clock. */
function transition(property = "transform") {
    const done = Promise.withResolvers<Animation>();
    let state: AnimationPlayState = "running";
    const animation = {
        transitionProperty: property,
        get playState() {
            return state;
        },
        finished: done.promise
    } as CSSTransition;
    return {
        animation,
        finish: () => {
            state = "finished";
            done.resolve(animation);
        },
        cancel: () => {
            state = "idle";
            done.reject(new DOMException("Transition canceled", "AbortError"));
        }
    };
}
async function mountSeat(viewportWidth = 1440, canShow = true, entryCount = 0, opener = false, keepMounted = false) {
    const runtime = await SlotTestRuntime.create();
    runtimes.push(runtime);
    const frame = {
        openRightbar: vi.fn(), closeRightbar: vi.fn(), panelInfo: runtime.panelInfo
    };
    const pin = vi.fn<(address: string, signal: AbortSignal) => void>();
    runtime.ctx.provide("layout", frame as never);
    runtime.ctx.provide("resources", {
        pin
    } as never);
    const locale = new LocaleRuntime(runtime.ctx);
    runtime.ctx.provide("locale", locale);
    const catalog = createSnapshotStore<readonly ShortcutCatalogEntry[]>([]);
    runtime.ctx.provide("shortcuts", {
        register: () => () => {
        }, catalog
    } as never);
    runtime.slots.installLocale(locale);
    await runtime.mount({
        inject: [
            ...injectMenus
        ], apply: applyMenus
    }, syncedConfig({
        resolutionTimeoutMs: 1000
    }));
    await runtime.declare({
        "sidebar-right.test.opener": {
            kind: "single", scope: "session"
        },
        rightbar: {
            kind: "single", scope: "root"
        },
        "shell.overlay": {
            kind: "list", scope: "root"
        },
        "conversation.session.header.corner": {
            kind: "single", scope: "session"
        }
    });
    await runtime.sessions.add({
        id: SESSION
    });
    let reference = runtime.sessions.retainFor(runtime.ctx, SESSION, {
        source: "mainView", facets: {
            conversation: true
        }
    });
    const feature = await runtime.mount({
        inject: [
            ...inject
        ], apply
    });
    // The frame mounts the Conversation column before the right column, so a
    // Conversation component's mount effect runs before the seat's. The opener
    // stands in for one that opens a resource as soon as a seat is mounted — it
    // reads `mounted` the way a slot component reads its bound hook — and shows
    // only while the Conversation is selected, as the main panel does.
    const opened: string[] = [];
    const OpenerMount = defineComponent(() => {
        const mounted = bindSnapshotSelector(runtime.ctx.sidebarRight.mounted)((value) => value);
        watchEffect(() => {
            if (mounted.value === undefined)
                return;
            const address = `dsh-resource://file/session/s-test/arrival-${opened.length + 1}.txt`;
            runtime.ctx.sidebarRight.openResource(address);
            opened.push(address);
        });
        return () => null;
    });
    const Opener = defineComponent((props: PropsRuntime<"sidebar-right.test.opener">) => {
        const visible = props.usePanelInfo((info) => info.activePanelId === null);
        return () => (props.armed && visible.value ? vueH(OpenerMount) : null);
    }, {
        props: [
            "usePanelInfo",
            "armed"
        ], inheritAttrs: false
    });
    let arm = async (_armed: boolean): Promise<void> => {
        throw new Error("mountSeat(opener = true) renders the opener");
    };
    let openerView: SlotView<"sidebar-right.test.opener"> | undefined;
    if (opener) {
        await act(async () => {
            runtime.slots.register({
                name: "sidebar-right.test.opener"
            }, Opener);
        });
        const view = await runtime.renderSlot("sidebar-right.test.opener", {
            armed: false
        }, {
            session: reference
        });
        openerView = view;
        arm = async (armed) => {
            await view.update({
                armed
            });
        };
    }
    const bodies = new Map<string, SidebarRightTabInfo>();
    const titles = new Map<string, SidebarRightTabInfo>();
    const hooks = new Map<string, PropsRuntime<"sidebar.right.pane.tab">["useTabInfo"]>();
    let mounts = 0;
    const Body = defineComponent((props: PropsRuntime<"sidebar.right.pane.tab">) => {
        const infoRef = props.useTabInfo();
        const instance = ++mounts;
        return () => {
            const info = infoRef.value;
            bodies.set(info.tab.id, info);
            hooks.set(info.tab.id, props.useTabInfo);
            expect([
                "tabInfo",
                "tab",
                "paneId",
                "visible",
                "navigation",
                "signal",
                "tabActions"
            ].filter((key) => key in props)).toEqual([]);
            return vueH("span", {
                "data-tab-body": info.tab.id,
                "data-instance": instance,
                "data-revision": info.tab.navigation.revision
            }, []);
        };
    }, {
        props: [
            "useTabInfo"
        ], inheritAttrs: false
    });
    const Title = defineComponent((props: PropsRuntime<"sidebar.right.pane.tab.title">) => {
        const infoRef = props.useTabInfo();
        return () => {
            const info = infoRef.value;
            titles.set(info.tab.id, info);
            return vueH("span", {
                "data-tab-title": info.tab.id
            }, [
                info.tab.title
            ]);
        };
    }, {
        props: [
            "useTabInfo"
        ], inheritAttrs: false
    });
    await act(async () => {
        runtime.ctx.sidebarRightTabs.register({
            id: "test/text",
            kind: "text",
            priority: "builtin",
            patterns: [
                "dsh-resource://file/**"
            ],
            title: (address) => address.slice(address.lastIndexOf("/") + 1),
            keepMounted,
            guide: Array.from({
                length: entryCount
            }, (_, order) => ({
                id: String(order),
                order,
                title: () => "Test",
                description: () => "Test page"
            }))
        });
        runtime.slots.register({
            name: "sidebar.right.pane.tab", key: "test/text"
        }, Body);
        runtime.slots.register({
            name: "sidebar.right.pane.tab.title", key: "test/text"
        }, Title);
    });
    const view = await runtime.renderSlot("rightbar", {
        width: 420, viewportWidth, canShow
    });
    const registerPage = (kind: string, multiple = false): void => {
        runtime.ctx.sidebarRightTabs.register({
            id: `test/${kind}`,
            kind,
            multiple,
            title: () => kind
        });
        runtime.slots.register({
            name: "sidebar.right.pane.tab", key: `test/${kind}`
        }, Body);
    };
    const instance = runtime.storeOf("rightbar.session", reference) as ReturnType<ReturnType<typeof createSidebarRightStore>["create"]>;
    const controller = runtime.ctx.sidebarRight;
    const layout = () => instance.getSnapshot().bySession[SESSION]!.layout;
    const open = async (name = "a.txt", options?: Parameters<typeof controller.openResource>[1]) => {
        await act(() => {
            controller.openResource(`dsh-resource://file/session/s-test/${name}`, options);
        });
        return controller.active()!;
    };
    const selectSession = (id: SessionId): void => {
        const next = runtime.sessions.retainFor(runtime.ctx, id, {
            source: "mainView", facets: {
                conversation: true
            }
        });
        reference.release();
        reference = next;
    };
    return {
        runtime,
        feature,
        controller,
        instance,
        actions: instance.actions,
        layout,
        open,
        selectSession,
        frame,
        pin,
        bodies,
        titles,
        hooks,
        view,
        arm,
        opened,
        registerPage,
        catalog,
        openerView: () => openerView!
    };
}
it('offers an outside drop to the session destination before falling back to a float', async () => {
    const h = await mountSeat();
    await act(() => { h.controller.openTab('guide'); });
    const tab = h.controller.active()!;
    const drop = () => act(() => {
        const chip = element(h.view.container, `[data-dockkit-tab="${tab.id}"]`);
        const pointer = (type: string, x: number, y: number) => Object.assign(
            new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }), { pointerId: 7 });
        chip.dispatchEvent(pointer('pointerdown', 1, 1));
        window.dispatchEvent(pointer('pointermove', 1800, 800));
        window.dispatchEvent(pointer('pointerup', 2000, 900));
    });
    const accept = vi.fn(() => true as const);
    const dispose = h.runtime.ctx.on('sidebar-right/drop-outside', accept);
    await drop();
    expect(accept).toHaveBeenCalledExactlyOnceWith(SESSION, tab.id, 2000, 900);
    expect(h.layout().floats).toHaveLength(0);
    dispose();
    await drop();
    expect(accept).toHaveBeenCalledOnce();
    expect(h.layout().floats.some(id => getPane(h.layout(), id).tabs.includes(tab.id))).toBe(true);
});
it('releases an unretained body after display and mounts again for a new eager revision', async () => {
    const h = await mountSeat();
    await act(async () => {
        h.runtime.ctx.sidebarRightTabs.register({ id: 'test/temporary', kind: 'temporary', title: () => 'Temporary' });
        h.runtime.slots.register({ name: 'sidebar.right.pane.tab', key: 'test/temporary' }, () => vueH('input', { 'data-temporary-body': '' }));
    });
    const body = () => document.querySelector('[data-temporary-body]');
    await act(() => { h.controller.openTab('guide'); });
    for (let revision = 0; revision < 2; revision++) {
        await act(() => { h.controller.openTab('temporary', {openMode:'background-eager'}); });
        const mounted = body();
        expect(mounted).not.toBeNull();
        const tab = h.controller.tabsIn(SESSION).find(item => item.kind === 'temporary')!;
        await act(() => { h.actions.focusTab(SESSION, tab.id); });
        expect(body()).toBe(mounted);
        await act(() => { h.controller.openTab('guide'); });
        expect(body()).toBeNull();
    }
});
it('mounts a lazy tab only on eager reuse and reveals the same body', async () => {
    const h = await mountSeat();
    await act(async () => {
        h.runtime.ctx.sidebarRightTabs.register({ id: 'test/eager', kind: 'eager', keepMounted: true, title: () => 'Eager' });
        h.runtime.slots.register({ name: 'sidebar.right.pane.tab', key: 'test/eager' }, () => vueH('input', { 'data-eager-body': '' }));
    });
    const body = () => document.querySelector('[data-eager-body]');
    await act(() => { h.controller.openTab('guide'); });
    const foreground = h.controller.active()!.id;
    await act(() => { h.controller.openTab('eager', {openMode:'background-lazy'}); });
    expect(body()).toBeNull();
    await act(() => { h.controller.openTab('eager', {openMode:'background-eager'}); });
    const mounted = body();
    expect(mounted).not.toBeNull();
    expect(h.controller.active()?.id).toBe(foreground);
    await act(() => { h.controller.openTab('eager'); });
    expect(h.controller.active()?.kind).toBe('eager');
    expect(body()).toBe(mounted);
});
it("keeps duplicate Session Tabs independent and preserves a body through docking and float focus", async () => {
    const h = await mountSeat();
    await act(async () => {
        h.runtime.ctx.sidebarRightTabs.register({
            id: "test/shared",
            kind: "shared",
            keepMounted: true,
            title: () => "Shared"
        });
        h.runtime.slots.register({
            name: "sidebar.right.pane.tab", key: "test/shared"
        }, () => vueH("input", {
            "data-page-input": ""
        }, []));
    });
    await act(() => {
        h.controller.openTab("shared");
    });
    const tab = h.controller.active()!;
    const body = document.querySelector<HTMLInputElement>("[data-page-input]")!;
    const cell = body.closest("[data-dockkit-host]");
    const close = vi.fn();
    h.runtime.ctx.effect(() => h.controller.registerCloseHandler("shared", close));
    await act(() => {
        h.controller.openTab("shared", {
            replaceTab: tab.id, revealIfOpened: false
        });
    });
    expect(close).not.toHaveBeenCalled();
    let otherPane: PaneId | undefined;
    await act(() => {
        otherPane = h.controller.split();
    });
    await act(async () => await fireEvent.click(body));
    expect(h.controller.active()?.id).toBe(tab.id);
    expect(otherPane).toBeDefined();
    await act(() => {
        h.controller.openTab("shared", {
            paneId: otherPane!,
            revealIfOpened: false,
            preferNewPane: true
        });
    });
    expect(h.controller.tabsIn(SESSION).filter((tab) => tab.kind === "shared")).toHaveLength(2);
    const duplicate = h.controller.active()!;
    expect(duplicate.id).not.toBe(tab.id);
    expect(document.querySelectorAll("[data-page-input]")).toHaveLength(2);
    await act(() => {
        h.controller.close(duplicate.id);
    });
    await act(() => {
        h.controller.float(tab.id);
    });
    expect(document.querySelector("[data-page-input]")).toBe(body);
    expect(body.closest("[data-dockkit-host]")).toBe(cell);
    const floating = h.controller.focusedTarget(body)!;
    expect(floating.host).toBe("float");
    await act(() => {
        h.actions.setExpanded(SESSION, false);
    });
    expect(body.closest("[hidden]")).toBeNull();
    expect(body.closest("[aria-hidden=\"true\"]")).toBeNull();
    await act(() => {
        body.focus();
    });
    expect(h.controller.focusedTarget()?.tabId).toBe(tab.id);
    await act(() => {
        h.controller.dock(floating.paneId);
    });
    expect(document.querySelector("[data-page-input]")).toBe(body);
    // Docking expands the collapsed column, which shows the same body.
    expect(h.controller.isExpanded()).toBe(true);
    expect(body.closest("[aria-hidden=\"true\"]")).toBeNull();
    expect(body.closest("[data-dockkit-host]")).toBe(cell);
});
it("never detaches a retained page's embedded element across floating replacements, page opens, moves, and collapsing", async () => {
    const h = await mountSeat();
    // A Desktop browser page keeps its `webview` in the DOM; detaching it would reload the guest.
    const webview = document.createElement("webview");
    await act(async () => {
        h.runtime.ctx.sidebarRightTabs.register({
            id: "test/webapp",
            kind: "webapp",
            keepMounted: true,
            title: () => "Web app"
        });
        h.runtime.slots.register({
            name: "sidebar.right.pane.tab", key: "test/webapp"
        }, () => vueH("div", {
            "data-webview-host": "",
            ref: (host) => {
                if (host instanceof HTMLElement && !host.contains(webview))
                    host.append(webview);
            }
        }, []));
        h.registerPage("files");
    });
    await act(() => {
        h.controller.openTab("webapp");
    });
    const page = h.controller.active()!;
    const parent = webview.parentElement;
    expect(webview.isConnected).toBe(true);
    const observer = new MutationObserver(() => {
    });
    observer.observe(h.view.container, {
        childList: true, subtree: true
    });
    const detached = (): Node[] => observer
        .takeRecords()
        .flatMap((record) => [
        ...record.removedNodes
    ])
        .filter((node) => node === webview || node.contains(webview));
    const kept = (): void => {
        expect(detached()).toEqual([]);
        expect(webview.isConnected).toBe(true);
        expect(webview.parentElement).toBe(parent);
    };
    // A floating tab is replaced in its panel by new content, then reveals content already open.
    const a = await h.open("a.txt");
    await act(() => {
        h.controller.float(a.id);
    });
    await h.open("b.txt", {
        replaceTab: a.id
    });
    kept();
    const floating = h.controller.active()!;
    await h.open("c.txt");
    await h.open("c.txt", {
        replaceTab: floating.id
    });
    kept();
    // A page opens from a docked target and from a floating one.
    await act(() => {
        h.controller.openTabFromTarget("files", h.controller.commandTarget()!);
    });
    kept();
    const target = h.controller.focusedTarget(element(h.view.container, `[data-tab-body="${floating.id}"]`))!;
    await act(() => {
        h.controller.openTabFromTarget("files", target);
    });
    kept();
    // The page itself floats, docks, and moves to another pane.
    await act(() => {
        h.controller.float(page.id);
    });
    kept();
    const float = h.layout().floats.find((id) => getPane(h.layout(), id).tabs.includes(page.id))!;
    await act(() => {
        h.controller.dock(float);
    });
    kept();
    let other: PaneId | undefined;
    await act(() => {
        other = h.controller.split();
    });
    await act(() => {
        h.actions.placeTab(SESSION, page.id, other!, 0);
    });
    expect(getPane(h.layout(), other!).tabs).toContain(page.id);
    kept();
    await act(() => {
        h.controller.toggleExpanded();
    });
    expect(h.layout().expanded).toBe(false);
    await act(() => {
        h.controller.toggleExpanded();
    });
    kept();
    observer.disconnect();
});
it("retains a collapsed Session Tab and remounts an unretained hidden body", async () => {
    const h = await mountSeat();
    let latest: SidebarRightTabInfo | undefined;
    const Body = defineComponent((props: PropsRuntime<"sidebar.right.pane.tab">) => {
        const infoRef = props.useTabInfo();
        return () => {
            latest = infoRef.value;
            return vueH("input", {
                "data-retention-parity": ""
            }, []);
        };
    }, {
        props: [
            "useTabInfo"
        ], inheritAttrs: false
    });
    await act(async () => {
        h.runtime.ctx.sidebarRightTabs.register({
            id: "test/retention",
            kind: "retention",
            title: () => "Retention"
        });
        h.runtime.slots.register({
            name: "sidebar.right.pane.tab", key: "test/retention"
        }, Body);
    });
    await act(() => {
        h.controller.openTab("retention");
    });
    const tab = h.controller.active()!;
    const body = document.querySelector("[data-retention-parity]")!;
    const signal = latest!.tab.signal;
    await act(() => {
        h.controller.toggleExpanded();
    });
    expect(body.isConnected).toBe(true);
    expect(latest!.sidebar.expanded).toBe(false);
    expect(latest!.tab.visible).toBe(false);
    await act(() => {
        h.controller.toggleExpanded();
    });
    expect(document.querySelector("[data-retention-parity]")).toBe(body);
    await act(() => {
        h.controller.openTab("guide");
    });
    expect(body.isConnected).toBe(false);
    expect(signal.aborted).toBe(false);
    await act(() => {
        h.controller.focus(tab.id);
    });
    expect(document.querySelector("[data-retention-parity]")).not.toBe(body);
    expect(latest!.tab.signal).toBe(signal);
});
it("rebinds a restored Session Tab lifetime even when close and undo share one render", async () => {
    const h = await mountSeat();
    let lifetime: AbortSignal | undefined;
    const Body = defineComponent((props: PropsRuntime<"sidebar.right.pane.tab">) => {
        const infoRef = props.useTabInfo();
        const count = ref(0);
        return () => {
            lifetime = infoRef.value.tab.signal;
            return vueH("button", {
                "data-restored-tab": "",
                onClick: () => {
                    count.value++;
                }
            }, [
                count.value
            ]);
        };
    }, {
        props: [
            "useTabInfo"
        ], inheritAttrs: false
    });
    await act(async () => {
        h.runtime.ctx.sidebarRightTabs.register({
            id: "test/restored",
            kind: "restored",
            keepMounted: true,
            title: () => "Restored"
        });
        h.runtime.slots.register({
            name: "sidebar.right.pane.tab", key: "test/restored"
        }, Body);
    });
    await act(() => {
        h.controller.openTab("restored");
    });
    const tab = h.controller.active()!;
    const original = document.querySelector("[data-restored-tab]")!;
    const before = lifetime!;
    await act(async () => await fireEvent.click(original));
    await act(() => {
        h.controller.close(tab.id);
        h.controller._undo();
    });
    expect(h.controller.active()?.id).toBe(tab.id);
    expect(before.aborted).toBe(true);
    expect(lifetime).not.toBe(before);
    expect(document.querySelector("[data-restored-tab]")).not.toBe(original);
    expect(original.isConnected).toBe(false);
    expect(document.querySelector("[data-restored-tab]")?.textContent).toBe("0");
});
function element(container: HTMLElement, selector: string): HTMLElement {
    const node = container.querySelector<HTMLElement>(selector);
    if (node === null)
        throw new Error(`expected ${selector}`);
    return node;
}
describe("RightbarSeat presentation", () => {
    it("keeps a background retained body through standard-source registration and removal", async () => {
        const h = await mountSeat(1440, true, 0, false, true);
        const tab = await h.open("retained.txt");
        const body = element(h.view.container, `[data-tab-body="${tab.id}"]`);
        await act(async () => {
            await h.runtime.sessions.add({
                id: OTHER
            });
        });
        await act(() => {
            h.selectSession(OTHER);
        });
        expect(body.isConnected).toBe(true);
        let withdraw = () => {
        };
        await act(() => {
            withdraw = h.runtime.ctx.uiSession.provide({
                props: [
                    "sidebarRetentionProbe"
                ],
                resolve: () => ({
                    props: {
                        sidebarRetentionProbe: true
                    }
                })
            });
        });
        expect(element(h.view.container, `[data-tab-body="${tab.id}"]`)).toBe(body);
        await act(withdraw);
        expect(element(h.view.container, `[data-tab-body="${tab.id}"]`)).toBe(body);
        await act(() => {
            h.selectSession(SESSION);
        });
        expect(element(h.view.container, `[data-tab-body="${tab.id}"]`)).toBe(body);
        expect(h.bodies.get(tab.id)?.tab.signal.aborted).toBe(false);
    });
    it("releases the departing editable selection while retaining its draft", async () => {
        const h = await mountSeat();
        await act(() => {
            h.registerPage("files");
        });
        const editor = document.createElement("div");
        editor.setAttribute("contenteditable", "true");
        editor.tabIndex = 0;
        editor.textContent = "unsent draft";
        // jsdom does not implement the browser's inherited contenteditable flag.
        Object.defineProperty(editor, "isContentEditable", {
            value: true
        });
        h.view.container.append(editor);
        editor.focus();
        const selection = document.getSelection()!;
        selection.selectAllChildren(editor);
        selection.collapseToEnd();
        await act(() => {
            h.controller.openTabFromTarget("files", h.controller.commandTarget()!);
        });
        expect(document.activeElement?.hasAttribute("data-dockkit-pane")).toBe(true);
        expect(editor.contains(selection.anchorNode)).toBe(false);
        expect(editor.textContent).toBe("unsent draft");
    });
    it.each([
        "macos",
        "windows"
    ] as const)("keeps %s close commands on newly opened, revealed and replaced pages", async (platform) => {
        const h = await mountSeat();
        await act(() => {
            h.registerPage("browser", true);
            h.registerPage("files");
            h.registerPage("terminal", true);
        });
        const registry = new ShortcutRegistry("desktop", platform);
        const closeWindow = vi.fn();
        h.runtime.ctx.effect(() => registerSidebarShortcuts({
            register: (command) => registry.register(command), runtime: "desktop"
        }, h.controller, h.runtime.ctx.locale.bind("sidebarRight"), closeWindow));
        const focusedPane = () => document.activeElement?.getAttribute("data-dockkit-pane") ??
            document.activeElement?.getAttribute("data-dockkit-float");
        const close = async (): Promise<void> => {
            await act(() => {
                registry.dispatch({
                    code: "KeyW",
                    meta: platform === "macos",
                    control: platform === "windows",
                    alt: false,
                    shift: false,
                    repeat: false,
                    composing: false,
                    defaultPrevented: false
                }, {
                    target: document.activeElement, region: "page", modal: null
                }, vi.fn());
            });
        };
        const composer = document.createElement("textarea");
        h.view.container.append(composer);
        composer.focus();
        await act(() => {
            h.controller.toggleExpanded();
        });
        expect(focusedPane()).toBe(h.layout().activePaneId);
        await close();
        expect(h.layout().expanded).toBe(false);
        expect(closeWindow).not.toHaveBeenCalled();
        await act(() => {
            h.controller.toggleExpanded();
        });
        await act(() => {
            h.controller.openTabFromTarget("browser", h.controller.commandTarget()!);
        });
        expect(Object.values(h.layout().tabs).map((tab) => tab.kind)).toEqual([
            "browser"
        ]);
        expect(focusedPane()).toBe(h.layout().activePaneId);
        const input = document.createElement("input");
        element(h.view.container, "[data-tab-body]").append(input);
        input.focus();
        await act(() => {
            h.controller.openTabFromTarget("browser", h.controller.commandTarget()!);
        });
        expect(input.isConnected).toBe(false);
        expect(focusedPane()).toBe(h.layout().activePaneId);
        await close();
        expect(Object.values(h.layout().tabs).map((tab) => tab.kind)).toEqual([
            "browser"
        ]);
        await act(() => {
            h.controller.openTabFromTarget("files", h.controller.commandTarget()!);
        });
        const files = h.controller.active()!;
        await act(() => {
            h.controller.openTabFromTarget("browser", h.controller.commandTarget()!);
        });
        await act(() => {
            h.controller.openTabFromTarget("files", h.controller.commandTarget()!);
        });
        expect(h.controller.active()?.id).toBe(files.id);
        expect(focusedPane()).toBe(h.layout().activePaneId);
        await act(() => {
            h.controller.float(files.id);
        });
        const float = document.querySelector<HTMLElement>("[data-dockkit-float]")!;
        float.focus();
        await act(() => {
            h.controller.openTabFromTarget("files", h.controller.commandTarget()!);
        });
        expect(focusedPane()).toBe(float.dataset.dockkitFloat);
        await act(() => {
            h.controller.openTabFromTarget("terminal", h.controller.commandTarget()!);
        });
        expect(document.activeElement?.hasAttribute("data-dockkit-pane")).toBe(true);
        expect(h.controller.active()?.kind).toBe("terminal");
        await close();
        expect(h.layout().tabs[files.id]).toBeDefined();
        expect(closeWindow).not.toHaveBeenCalled();
        const outside = document.createElement("input");
        h.view.container.append(outside);
        outside.focus();
        await close();
        expect(closeWindow).toHaveBeenCalledOnce();
    });
    it("focuses the new pane after splitting replaces the focused pane DOM", async () => {
        const h = await mountSeat();
        await h.open();
        element(h.view.container, "[data-dockkit-tab]").focus();
        let created: PaneId | undefined;
        await act(() => {
            created = h.controller.split();
        });
        expect(document.activeElement?.getAttribute("data-dockkit-pane")).toBe(created);
    });
    it("focuses the dock on expansion while leaving floating focus alone on collapse", async () => {
        const h = await mountSeat();
        const tab = await h.open();
        await act(() => {
            h.controller.float(tab.id);
        });
        const floating = element(h.view.container, "[data-dockkit-float]");
        floating.focus();
        await act(() => {
            h.controller.toggleExpanded();
        });
        expect(document.activeElement).toBe(floating);
        await act(() => {
            h.controller.toggleExpanded();
        });
        expect(document.activeElement?.getAttribute("data-dockkit-pane")).toBe(dockPaneIds(h.layout())[0]);
    });
    it("retains the focused page when its body moves between docked and floating panes", async () => {
        const h = await mountSeat();
        const tab = await h.open();
        const input = document.createElement("input");
        document.querySelector<HTMLElement>("[data-tab-body]")!.append(input);
        input.focus();
        await act(async () => {
            h.controller.float(tab.id);
        });
        expect(document.activeElement).toBe(input);
        const paneId = input.closest<HTMLElement>("[data-dockkit-float]")?.dataset.dockkitFloat as PaneId | undefined;
        expect(paneId).toBeDefined();
        await act(async () => {
            h.controller.dock(paneId!);
        });
        expect(document.activeElement).toBe(input);
        expect(input.closest<HTMLElement>("[data-dockkit-pane]")?.dataset.dockkitPane).toBe(h.layout().activePaneId);
    });
    it("hides for a global main panel and retains the Session sidebar state", async () => {
        const h = await mountSeat();
        await h.open("retained.txt");
        const retained = h.layout();
        await act(() => {
            h.runtime.panelInfo.set({
                activePanelId: "other-panel" as MainPanelId
            });
        });
        expect(element(h.view.container, "[data-sidebar-right-session]").hidden).toBe(true);
        expect(h.frame.closeRightbar).toHaveBeenCalled();
        expect(h.layout()).toBe(retained);
        await act(() => {
            h.runtime.panelInfo.set({
                activePanelId: null
            });
        });
        expect(h.view.container.querySelector("[data-sidebar-right-panel]")).not.toBeNull();
        expect(h.layout()).toBe(retained);
    });
    it("names the on-screen Session before a Conversation opener acts in the commit that returns from a global panel", async () => {
        const h = await mountSeat(1440, true, 0, true);
        const errors = vi.spyOn(console, "error").mockImplementation(() => {
        });
        expect(h.controller.mounted.getSnapshot()).toBe(SESSION);
        // Armed while the Session is already on screen: the ordinary case.
        await act(async () => {
            await h.arm(true);
        });
        expect(h.opened).toHaveLength(1);
        expect(Object.values(h.layout().tabs).map((tab) => tab.contentId)).toEqual(h.opened);
        // A global panel takes the Conversation's place and hides the Sidebar.
        await act(() => {
            h.runtime.panelInfo.set({
                activePanelId: "other-panel" as MainPanelId
            });
        });
        expect(element(h.view.container, "[data-sidebar-right-session]").hidden).toBe(true);
        expect(h.controller.mounted.getSnapshot()).toBeUndefined();
        // Returning names the Session before the Conversation renders, so the
        // opener's effect in that commit opens into the Session's store.
        await act(() => {
            h.runtime.panelInfo.set({
                activePanelId: null
            });
        });
        expect(h.controller.mounted.getSnapshot()).toBe(SESSION);
        expect(h.opened).toHaveLength(2);
        expect(Object.values(h.layout().tabs).map((tab) => tab.contentId)).toEqual(h.opened);
        expect(h.controller.active()?.contentId).toBe(h.opened[1]);
        expect(errors.mock.calls
            .map((call) => String(call[0]))
            .filter((text) => text.includes("slot entry crashed"))).toEqual([]);
        expect(document.querySelector("[data-slot-error]")).toBeNull();
    });
    it("keeps the on-screen Session through its own store commits", async () => {
        const h = await mountSeat(1440, true, 0, true);
        const errors = vi.spyOn(console, "error").mockImplementation(() => {
        });
        const published: (SessionId | undefined)[] = [];
        const stop = h.controller.mounted.subscribe(() => {
            published.push(h.controller.mounted.getSnapshot());
        });
        try {
            // The opener mounts in the commit that also carries a store commit of the
            // seat, and its effect runs before the seat's own effects.
            await act(async () => {
                h.actions.toggleExpanded(SESSION);
                await h.arm(true);
            });
            expect(published).toEqual([]);
            expect(h.opened).toHaveLength(1);
            expect(Object.values(h.layout().tabs).map((tab) => tab.contentId)).toContain(h.opened[0]);
            expect(errors.mock.calls
                .map((call) => String(call[0]))
                .filter((text) => text.includes("slot entry crashed"))).toEqual([]);
        }
        finally {
            stop();
        }
    });
    it("names the arriving Session before a Conversation opener acts in the commit that switches Sessions", async () => {
        const h = await mountSeat(1440, true, 0, true);
        const errors = vi.spyOn(console, "error").mockImplementation(() => {
        });
        // The opener holds its own reference, as the Conversation does for its Session.
        const conversation = h.runtime.sessions.retainFor(h.runtime.ctx, SESSION);
        await act(async () => {
            await h.openerView().update({
                armed: false
            }, {
                session: conversation
            });
        });
        await act(async () => {
            await h.runtime.sessions.add({
                id: OTHER
            });
        });
        await act(async () => {
            h.selectSession(OTHER);
        });
        expect(h.controller.mounted.getSnapshot()).toBe(OTHER);
        // Switching back swaps the seats in the commit that mounts the opener: the
        // departing seat leaves, and the arriving one renders after the opener.
        await act(async () => {
            h.selectSession(SESSION);
            await h.openerView().update({
                armed: true
            }, {
                session: conversation
            });
        });
        expect(h.controller.mounted.getSnapshot()).toBe(SESSION);
        expect(h.opened).toHaveLength(1);
        expect(Object.values(h.layout().tabs).map((tab) => tab.contentId)).toContain(h.opened[0]);
        expect(errors.mock.calls
            .map((call) => String(call[0]))
            .filter((text) => text.includes("slot entry crashed"))).toEqual([]);
        conversation.release();
    });
    it.each([
        0, 1, 2
    ])("selects the default from %i guide entries and protects only a sole guide", async (entryCount) => {
        const h = await mountSeat(1440, true, entryCount);
        await act(() => {
            h.controller.toggleExpanded();
        });
        const initial = Object.values(h.layout().tabs)[0]!;
        expect(initial.kind).toBe(entryCount === 1 ? "text" : "guide");
        if (entryCount !== 1) {
            expect(h.view.container.querySelectorAll("[data-dockkit-tab-close]")).toHaveLength(0);
            const before = h.layout();
            await act(() => {
                h.controller.close(initial.id);
            });
            expect(h.layout()).toBe(before);
            await act(async () => await fireEvent.contextMenu(element(h.view.container, "[data-dockkit-tab]")));
            expect(document.querySelector("[data-dockkit-tab-menu] [role^=\"menuitem\"]")).toBeNull();
            expect(h.view.container.querySelector("[data-dockkit-add-tab]")).toBeNull();
            return;
        }
        expect(h.view.container.querySelector(`[data-dockkit-tab-close="${initial.id}"]`)).not.toBeNull();
        await act(() => {
            h.controller.close(initial.id);
        });
        expect(h.layout().expanded).toBe(false);
        // The close leaves the layout empty; the next expansion reseeds.
        expect(Object.keys(h.layout().tabs)).toHaveLength(0);
        await act(() => {
            h.controller.toggleExpanded();
        });
        const reseeded = Object.values(h.layout().tabs)[0]!;
        expect(reseeded.kind).toBe("text");
        expect(reseeded.id).not.toBe(initial.id);
        await act(async () => await fireEvent.click(element(h.view.container, "[data-dockkit-add-tab]")));
        const guide = Object.values(h.layout().tabs).find((tab) => tab.kind === "guide")!;
        expect(h.view.container.querySelector("[data-dockkit-add-tab]")).toBeNull();
        expect(h.view.container.querySelector(`[data-dockkit-tab-close="${reseeded.id}"]`)).not.toBeNull();
        expect(h.view.container.querySelector(`[data-dockkit-tab-close="${guide.id}"]`)).not.toBeNull();
        await act(() => {
            h.controller.close(reseeded.id);
        });
        expect(h.layout().tabs[reseeded.id]).toBeUndefined();
        expect(h.view.container.querySelector(`[data-dockkit-tab-close="${guide.id}"]`)).toBeNull();
        const preview = await h.open("ordinary.txt");
        expect(h.view.container.querySelector(`[data-dockkit-tab-close="${preview.id}"]`)).not.toBeNull();
        await act(() => {
            h.controller.close(preview.id);
        });
        expect(h.layout().tabs[preview.id]).toBeUndefined();
        expect(Object.keys(h.layout().tabs)).toEqual([
            guide.id
        ]);
        expect(h.view.container.querySelectorAll("[data-dockkit-tab-close]")).toHaveLength(0);
        await act(() => {
            h.controller.split();
        });
        expect(Object.values(h.layout().tabs).map((tab) => tab.kind)).toEqual([
            "guide",
            "text"
        ]);
    });
    it("offers close for a floating tab while the docked pane keeps its sole tab", async () => {
        const h = await mountSeat();
        const floating = await h.open("floating.txt");
        await act(() => {
            h.controller.float(floating.id);
        });
        const paneId = getPane(h.layout(), h.layout().floats[0]!).id;
        expect(h.view.container.querySelector("[data-dockkit-tab-close]")).toBeNull();
        const close = document.querySelector<HTMLButtonElement>(`[data-dockkit-float-close="${paneId}"]`);
        expect(close).not.toBeNull();
        await act(async () => await fireEvent.click(close!));
        expect(h.layout().tabs[floating.id]).toBeUndefined();
        expect(h.layout().floats).toHaveLength(0);
        expect(getPane(h.layout(), h.layout().rootId).tabs).toHaveLength(1);
    });
    it("keeps the panel mounted while collapsed and releases the frame on unmount", async () => {
        const h = await mountSeat();
        const panel = element(h.view.container, "[data-sidebar-right-panel]");
        expect(panel.hasAttribute("data-sidebar-right-open")).toBe(false);
        expect(panel.getAttribute("aria-hidden")).toBe("true");
        expect(h.frame.closeRightbar).toHaveBeenCalled();
        await h.open();
        expect(element(h.view.container, "[data-sidebar-right-panel]")).toBe(panel);
        expect(panel.hasAttribute("data-sidebar-right-open")).toBe(true);
        expect(h.frame.openRightbar).toHaveBeenLastCalledWith(true, false);
        await h.runtime.dispose();
        expect(h.frame.closeRightbar).toHaveBeenCalled();
    });
    it("marks the panel as opening from the opening render until its slide ends", async () => {
        const h = await mountSeat();
        const panel = element(h.view.container, "[data-sidebar-right-panel]");
        expect(panel.hasAttribute("data-sidebar-right-opening")).toBe(false);
        await h.open();
        // The tab the opening seeds mounts under the mark, so it starts at the closed position.
        const host = element(h.view.container, "[data-dockkit-host='dock']");
        expect(panel.hasAttribute("data-sidebar-right-opening")).toBe(true);
        await act(async () => await fireEvent.transitionEnd(host));
        expect(panel.hasAttribute("data-sidebar-right-opening")).toBe(false);
        await act(() => {
            h.actions.splitPane(SESSION);
        });
        expect(panel.hasAttribute("data-sidebar-right-opening")).toBe(false);
        await act(async () => await fireEvent.click(element(h.view.container, "[data-sidebar-right-toggle]")));
        expect(panel.hasAttribute("data-sidebar-right-opening")).toBe(false);
        await act(() => {
            h.actions.setExpanded(SESSION, true);
        });
        expect(panel.hasAttribute("data-sidebar-right-opening")).toBe(true);
        // Closing before the slide ends clears the mark.
        await act(async () => await fireEvent.click(element(h.view.container, "[data-sidebar-right-toggle]")));
        expect(panel.hasAttribute("data-sidebar-right-opening")).toBe(false);
        // Leaving the screen cancels the slide, so returning shows the items in place.
        await act(() => {
            h.actions.setExpanded(SESSION, true);
        });
        expect(panel.hasAttribute("data-sidebar-right-opening")).toBe(true);
        await act(() => {
            h.runtime.panelInfo.set({
                activePanelId: "other-panel" as MainPanelId
            });
        });
        await act(() => {
            h.runtime.panelInfo.set({
                activePanelId: null
            });
        });
        expect(panel.hasAttribute("data-sidebar-right-opening")).toBe(false);
    });
    it("fills the viewport without replacing the content tree or releasing the wide track", async () => {
        const h = await mountSeat();
        const tab = await h.open();
        const panel = element(h.view.container, "[data-sidebar-right-panel]");
        const body = element(h.view.container, "[data-tab-body]");
        expect(panel.style.width).toBe("420px");
        await act(async () => await fireEvent.click(element(h.view.container, "[data-sidebar-right-mode]")));
        expect(h.layout().mode).toBe("fullscreen");
        expect(panel.style.width).toBe("calc(1px + 100vw)");
        expect(panel.style.getPropertyValue("--dsh-sidebar-width")).toBe("calc(100vw + 1px)");
        expect(panel.dataset["sidebarRightPanel"]).toBe("fullscreen");
        expect(element(h.view.container, "[data-tab-body]")).toBe(body);
        expect(h.frame.openRightbar).toHaveBeenLastCalledWith(true, true);
        expect(h.bodies.get(tab.id)?.sidebar).toEqual({
            expanded: true, fullscreen: true
        });
        await act(async () => await fireEvent.click(element(h.view.container, "[data-sidebar-right-mode]")));
        expect(panel.style.width).toBe("420px");
        expect(element(h.view.container, "[data-tab-body]")).toBe(body);
        expect(h.frame.openRightbar).toHaveBeenLastCalledWith(true, false);
        await act(async () => await fireEvent.click(element(h.view.container, "[data-sidebar-right-toggle]")));
        expect(h.layout().expanded).toBe(false);
        expect(h.frame.closeRightbar).toHaveBeenCalled();
    });
    it("derives narrow fullscreen without recording mode and returns to normal when widened", async () => {
        const h = await mountSeat(767, false);
        await h.open();
        expect(h.layout().mode).toBe("push");
        expect(h.frame.openRightbar).toHaveBeenLastCalledWith(false, true);
        const stored = h.instance.getSnapshot();
        const body = element(h.view.container, "[data-tab-body]");
        await h.view.update({
            width: 420, viewportWidth: 768, canShow: true
        });
        expect(h.instance.getSnapshot()).toBe(stored);
        expect(element(h.view.container, "[data-tab-body]")).toBe(body);
        expect(h.frame.openRightbar).toHaveBeenLastCalledWith(true, false);
    });
    it("closes on automatic fullscreen exit and stays closed after widening", async () => {
        const h = await mountSeat(500, false);
        const tab = await h.open();
        const signal = h.bodies.get(tab.id)!.tab.signal;
        await act(async () => await fireEvent.click(element(h.view.container, "[data-sidebar-right-mode]")));
        expect(h.layout().expanded).toBe(false);
        expect(h.layout().mode).toBe("push");
        const stored = h.instance.getSnapshot();
        await h.view.update({
            width: 420, viewportWidth: 1440, canShow: true
        });
        expect(h.instance.getSnapshot()).toBe(stored);
        expect(h.layout().tabs[tab.id]).toBeDefined();
        expect(signal.aborted).toBe(false);
        expect(h.layout().expanded).toBe(false);
    });
    it("applies the automatic fullscreen rule of the width it renders at to the fullscreen command", async () => {
        const h = await mountSeat();
        await h.open();
        // Narrowed below the automatic fullscreen width, the command closes the panel.
        await h.view.update({
            width: 420, viewportWidth: 700, canShow: false
        });
        await act(async () => await fireEvent.click(element(h.view.container, "[data-sidebar-right-mode]")));
        expect(h.layout().expanded).toBe(false);
        expect(h.layout().mode).toBe("push");
        // Widened again, the command switches the recorded mode.
        await h.view.update({
            width: 420, viewportWidth: 1440, canShow: true
        });
        await act(() => {
            h.controller.toggleExpanded();
        });
        await act(async () => await fireEvent.click(element(h.view.container, "[data-sidebar-right-mode]")));
        expect(h.layout().expanded).toBe(true);
        expect(h.layout().mode).toBe("fullscreen");
    });
    it("preserves manual fullscreen through narrow and wide viewport changes", async () => {
        const h = await mountSeat();
        await h.open();
        await act(async () => await fireEvent.click(element(h.view.container, "[data-sidebar-right-mode]")));
        const stored = h.instance.getSnapshot();
        await h.view.update({
            width: 420, viewportWidth: 500, canShow: false
        });
        expect(h.frame.openRightbar).toHaveBeenLastCalledWith(false, true);
        await h.view.update({
            width: 420, viewportWidth: 1440, canShow: true
        });
        expect(h.frame.openRightbar).toHaveBeenLastCalledWith(true, true);
        expect(h.instance.getSnapshot()).toBe(stored);
    });
    it("collapses a normal panel that cannot fit without clearing records or reopening on growth", async () => {
        const h = await mountSeat();
        const tab = await h.open();
        const signal = h.bodies.get(tab.id)!.tab.signal;
        await h.view.update({
            width: 420, viewportWidth: 900, canShow: false
        });
        expect(h.layout().expanded).toBe(false);
        expect(h.layout().tabs[tab.id]).toBeDefined();
        expect(signal.aborted).toBe(false);
        const stored = h.instance.getSnapshot();
        await h.view.update({
            width: 420, viewportWidth: 1440, canShow: true
        });
        expect(h.instance.getSnapshot()).toBe(stored);
        expect(h.layout().expanded).toBe(false);
    });
});
describe("RightbarSeat fullscreen entry", () => {
    it("retains the previous report until its transform finishes, then leaves the track in place on exit", async () => {
        const h = await mountSeat();
        await act(() => {
            h.actions.setMode(SESSION, "fullscreen");
        });
        const panel = element(h.view.container, "[data-sidebar-right-panel]");
        const slide = transition();
        const unrelated = transition("opacity");
        vi.spyOn(panel, "getAnimations").mockReturnValue([
            slide.animation, unrelated.animation
        ]);
        h.frame.closeRightbar.mockClear();
        await h.open();
        expect(panel.hasAttribute("data-sidebar-right-open")).toBe(true);
        expect(panel.dataset["sidebarRightPanel"]).toBe("fullscreen");
        expect(h.frame.openRightbar).not.toHaveBeenCalled();
        expect(h.frame.closeRightbar).not.toHaveBeenCalled();
        await act(async () => {
            slide.finish();
            await slide.animation.finished;
        });
        expect(h.frame.openRightbar).toHaveBeenCalledExactlyOnceWith(true, true);
        await act(async () => await fireEvent.click(element(h.view.container, "[data-sidebar-right-mode]")));
        expect(h.frame.openRightbar).toHaveBeenLastCalledWith(true, false);
        unrelated.finish();
    });
    it("reports immediately without a transform transition, including zero-duration and reduced-motion entry", async () => {
        const h = await mountSeat();
        await act(() => {
            h.actions.setMode(SESSION, "fullscreen");
        });
        const unrelated = transition("opacity");
        const ended = transition();
        ended.finish();
        vi.spyOn(element(h.view.container, "[data-sidebar-right-panel]"), "getAnimations").mockReturnValue([
            unrelated.animation, ended.animation
        ]);
        await h.open();
        expect(h.frame.openRightbar).toHaveBeenCalledExactlyOnceWith(true, true);
        unrelated.finish();
    });
    it("reports when reduced motion cancels the entering transition", async () => {
        const h = await mountSeat(767, false);
        const slide = transition();
        vi.spyOn(element(h.view.container, "[data-sidebar-right-panel]"), "getAnimations").mockReturnValue([
            slide.animation
        ]);
        await h.open();
        expect(h.frame.openRightbar).not.toHaveBeenCalled();
        await act(async () => {
            slide.cancel();
            await Promise.allSettled([
                slide.animation.finished
            ]);
        });
        expect(h.frame.openRightbar).toHaveBeenCalledExactlyOnceWith(false, true);
    });
    it("waits for a replacement transform after cancellation", async () => {
        const h = await mountSeat(767, false);
        const first = transition();
        const replacement = transition();
        const animations = vi
            .spyOn(element(h.view.container, "[data-sidebar-right-panel]"), "getAnimations")
            .mockReturnValue([
            first.animation
        ]);
        await h.open();
        animations.mockReturnValue([
            replacement.animation
        ]);
        await act(async () => {
            first.cancel();
            await Promise.allSettled([
                first.animation.finished
            ]);
        });
        expect(h.frame.openRightbar).not.toHaveBeenCalled();
        await act(async () => {
            replacement.finish();
            await replacement.animation.finished;
        });
        expect(h.frame.openRightbar).toHaveBeenCalledExactlyOnceWith(false, true);
    });
    it.each([
        "close",
        "push",
        "session",
        "unmount"
    ])("ignores a late completion after %s", async (change) => {
        const h = await mountSeat();
        await act(() => {
            h.actions.setMode(SESSION, "fullscreen");
        });
        const slide = transition();
        vi.spyOn(element(h.view.container, "[data-sidebar-right-panel]"), "getAnimations").mockReturnValue([
            slide.animation
        ]);
        await h.open();
        expect(h.frame.openRightbar).not.toHaveBeenCalled();
        if (change === "close")
            await act(async () => await fireEvent.click(element(h.view.container, "[data-sidebar-right-toggle]")));
        else if (change === "push")
            await act(async () => await fireEvent.click(element(h.view.container, "[data-sidebar-right-mode]")));
        else if (change === "session") {
            await h.runtime.sessions.add({
                id: OTHER
            });
            await act(() => {
                h.selectSession(OTHER);
            });
            await act(() => {
                h.controller.openResource("dsh-resource://file/session/s-other/b.txt");
            });
        }
        else
            await h.runtime.dispose();
        const openCalls = [
            ...h.frame.openRightbar.mock.calls
        ];
        const closeCalls = h.frame.closeRightbar.mock.calls.length;
        await act(async () => {
            slide.finish();
            await slide.animation.finished;
        });
        expect(h.frame.openRightbar.mock.calls).toEqual(openCalls);
        expect(h.frame.closeRightbar).toHaveBeenCalledTimes(closeCalls);
    });
    it("uses the current viewport report when entry crosses the fullscreen breakpoint", async () => {
        const h = await mountSeat();
        await act(() => {
            h.actions.setMode(SESSION, "fullscreen");
        });
        const slide = transition();
        vi.spyOn(element(h.view.container, "[data-sidebar-right-panel]"), "getAnimations").mockReturnValue([
            slide.animation
        ]);
        await h.open();
        await h.view.update({
            width: 420, viewportWidth: 500, canShow: false
        });
        expect(h.frame.openRightbar).not.toHaveBeenCalled();
        await act(async () => {
            slide.finish();
            await slide.animation.finished;
        });
        expect(h.frame.openRightbar).toHaveBeenCalledExactlyOnceWith(false, true);
    });
    it("does not delay normal presentation behind its slide", async () => {
        const h = await mountSeat();
        const slide = transition();
        const animations = vi
            .spyOn(element(h.view.container, "[data-sidebar-right-panel]"), "getAnimations")
            .mockReturnValue([
            slide.animation
        ]);
        await h.open();
        expect(h.frame.openRightbar).toHaveBeenCalledExactlyOnceWith(true, false);
        expect(animations).not.toHaveBeenCalled();
        slide.finish();
    });
});
describe("slot-owned useTabInfo", () => {
    it("updates body and title navigation with no layout commit and retains the bound hook", async () => {
        const h = await mountSeat();
        const tab = await h.open("a.txt", {
            params: {
                line: 3
            }
        });
        const stored = h.instance.getSnapshot();
        const hook = h.hooks.get(tab.id);
        const signal = h.bodies.get(tab.id)!.tab.signal;
        await act(() => {
            h.controller.tabDomain.navigate(SESSION, tab.id, {
                address: tab.contentId,
                params: {
                    line: 7
                }
            });
        });
        expect(h.instance.getSnapshot()).toBe(stored);
        expect(h.hooks.get(tab.id)).toBe(hook);
        expect(h.bodies.get(tab.id)?.tab.navigation).toEqual({
            address: tab.contentId,
            params: {
                line: 7
            },
            revision: 2
        });
        expect(h.titles.get(tab.id)?.tab.navigation).toBe(h.bodies.get(tab.id)?.tab.navigation);
        expect(h.bodies.get(tab.id)?.tab.signal).toBe(signal);
        expect(element(h.view.container, "[data-tab-body]").dataset["revision"]).toBe("2");
    });
    it("isolates same-kind record state and reports inactive titles, hiding, floating and docking", async () => {
        const h = await mountSeat();
        const a = await h.open("a.txt");
        const b = await h.open("b.txt");
        const bodyB = element(h.view.container, "[data-tab-body]");
        expect(h.titles.get(a.id)?.tab.visible).toBe(true);
        await act(() => {
            h.actions.focusTab(SESSION, a.id);
        });
        const bodyA = element(h.view.container, "[data-tab-body]");
        expect(bodyA.dataset["instance"]).not.toBe(bodyB.dataset["instance"]);
        expect(bodyA.dataset["tabBody"]).toBe(a.id);
        const signal = h.bodies.get(a.id)!.tab.signal;
        const docked = h.bodies.get(a.id)!.panel.id;
        expect(h.bodies.get(a.id)?.panel).toEqual({
            id: docked, isFloating: false
        });
        expect(h.titles.get(a.id)?.panel).toEqual({
            id: docked, isFloating: false
        });
        await act(() => {
            h.actions.setExpanded(SESSION, false);
        });
        expect(h.bodies.get(a.id)?.tab.visible).toBe(false);
        expect(h.titles.get(a.id)?.tab.visible).toBe(false);
        expect(h.titles.get(b.id)?.tab.visible).toBe(false);
        expect(element(h.view.container, "[data-tab-body]")).toBe(bodyA);
        expect(signal.aborted).toBe(false);
        await act(() => {
            h.controller.float(a.id);
        });
        expect(h.bodies.get(a.id)?.tab.visible).toBe(true);
        const paneId = h.bodies.get(a.id)!.panel.id;
        expect(h.layout().floats).toContain(paneId);
        expect(h.bodies.get(a.id)?.panel).toEqual({
            id: paneId, isFloating: true
        });
        expect(h.titles.get(a.id)?.panel).toEqual({
            id: paneId, isFloating: true
        });
        expect(h.bodies.get(a.id)?.tab.id).toBe(a.id);
        await act(() => {
            h.controller.dock(paneId);
        });
        expect(h.layout().floats).toHaveLength(0);
        expect(h.bodies.get(a.id)?.panel).toEqual({
            id: docked, isFloating: false
        });
        expect(h.titles.get(a.id)?.panel).toEqual({
            id: docked, isFloating: false
        });
        expect(h.bodies.get(a.id)?.tab.id).toBe(a.id);
        expect(h.bodies.get(a.id)?.tab.signal).toBe(signal);
    });
    it("keeps session records and navigation while unmounted, aborting only removal and plugin unload", async () => {
        const h = await mountSeat();
        const own = await h.open();
        const info = h.bodies.get(own.id)!;
        const stored = h.instance.getSnapshot();
        await h.runtime.sessions.add({
            id: OTHER
        });
        expect(h.instance.getSnapshot()).toBe(stored);
        expect(info.tab.signal.aborted).toBe(false);
        await act(() => {
            h.selectSession(OTHER);
        });
        await act(() => {
            h.controller.openResource("dsh-resource://file/session/s-other/other.txt", {
                params: {
                    line: 9
                }
            });
        });
        const otherTab = h.controller.active()!;
        expect(otherTab.id).toBe(own.id);
        const otherInfo = h.bodies.get(otherTab.id)!;
        expect(otherInfo.tab.signal).not.toBe(info.tab.signal);
        await act(() => {
            info.tab.actions.openResource("dsh-resource://file/session/s-test/b.txt");
        });
        expect(Object.values(h.layout().tabs).map((tab) => tab.title)).toContain("b.txt");
        expect(h.controller.active()?.contentId).toBe(otherTab.contentId);
        expect(h.bodies.get(otherTab.id)?.tab.navigation.params).toEqual({
            line: 9
        });
        await act(() => {
            info.tab.actions.close();
        });
        expect(info.tab.signal.aborted).toBe(true);
        expect(otherInfo.tab.signal.aborted).toBe(false);
        const remaining = h.bodies.get(h.controller.active()!.id)!;
        expect(remaining.tab.navigation.revision).toBe(1);
        await h.feature.dispose();
        expect(remaining.tab.signal.aborted).toBe(true);
        expect(otherInfo.tab.signal.aborted).toBe(true);
        expect(h.runtime.ctx.get("sidebarRight")).toBeUndefined();
    });
    it("updates guide replacements through the same hook and guide boxes through framework injection", async () => {
        const h = await mountSeat();
        // The first expansion seeds the guide the replacement renders over.
        await act(() => {
            h.controller.toggleExpanded();
        });
        let captured: SidebarRightTabInfo | undefined;
        await act(async () => {
            h.runtime.ctx.sidebarRightTabs.register({
                id: "test/files",
                kind: "files",
                title: () => "Files",
                guide: [
                    {
                        id: "default", order: 1, title: () => "Files"
                    }
                ]
            });
        });
        expect(h.view.container.querySelector("[data-sidebar-right-guide-entry=\"files\"]")).not.toBeNull();
        await act(async () => {
            h.runtime.slots.register({
                name: "sidebar.right.tab.guide", select: () => true
            }, defineComponent((props: PropsRuntime<"sidebar.right.tab.guide">) => {
                const info = props.useTabInfo();
                return () => {
                    captured = info.value;
                    return vueH("span", {
                        "data-guide-replacement": captured.tab.navigation.revision
                    });
                };
            }, {
                props: [
                    "useTabInfo"
                ], inheritAttrs: false
            }));
        });
        expect(h.view.container.querySelector("[data-sidebar-right-guide]")).toBeNull();
        expect(captured?.tab.kind).toBe("guide");
        await act(() => {
            h.controller.openTab("guide");
        });
        const stored = h.instance.getSnapshot();
        const guide = h.controller.active()!;
        await act(() => {
            h.controller.tabDomain.navigate(SESSION, guide.id, {
                address: guide.contentId,
                params: undefined
            });
        });
        expect(h.instance.getSnapshot()).toBe(stored);
        expect(captured?.tab.navigation.revision).toBe(2);
        expect(element(h.view.container, "[data-guide-replacement]").dataset["guideReplacement"]).toBe("2");
        expect(captured?.sidebar.expanded).toBe(true);
    });
    it("follows type replacement and returns to the builtin when it leaves", async () => {
        const h = await mountSeat();
        await h.open();
        let release = () => {
        };
        await act(async () => {
            release = h.runtime.ctx.sidebarRightTabs.register({
                id: "extension/text",
                kind: "text",
                title: () => "Extension"
            });
            h.runtime.slots.register({
                name: "sidebar.right.pane.tab", key: "extension/text"
            }, defineComponent((props: PropsRuntime<"sidebar.right.pane.tab">) => {
                const info = props.useTabInfo();
                return () => vueH("b", {
                    "data-extension": ""
                }, [
                    info.value.tab.title
                ]);
            }, {
                props: [
                    "useTabInfo"
                ], inheritAttrs: false
            }));
        });
        expect(element(h.view.container, "[data-extension]").textContent).toBe("a.txt");
        await act(async () => {
            release();
        });
        expect(h.view.container.querySelector("[data-extension]")).toBeNull();
        expect(h.view.container.querySelector("[data-tab-body]")).not.toBeNull();
    });
    it("renders unavailable kinds and keeps menu tab/dismiss arguments", async () => {
        const h = await mountSeat();
        let menu: SidebarRightTabMenuOwnerProps | undefined;
        await act(async () => {
            h.runtime.slots.register({
                name: "sidebar.right.tab.menu.item", id: "test"
            }, (props: PropsRuntime<"sidebar.right.tab.menu.item">) => {
                menu = props;
                return null;
            });
            h.actions.openContent(SESSION, {
                kind: "missing", contentId: "missing://content", title: "Missing"
            }, () => {
            });
        });
        expect(h.view.container.querySelector("[data-sidebar-right-unavailable]")).not.toBeNull();
        const chip = element(h.view.container, "[data-dockkit-tab]");
        await h.runtime.renderSlot("shell.overlay", {});
        await act(async () => await fireEvent.contextMenu(chip));
        await waitFor(() => {
            expect(menu).toBeDefined();
        });
        expect(menu?.tab.id).toBe(chip.getAttribute("data-dockkit-tab"));
        await act(() => {
            menu?.dismiss();
        });
        expect(document.querySelector("[data-dockkit-tab-menu]")).toBeNull();
    });
    it("keeps the current binding in the disabled split tooltip when it changes or is cleared", async () => {
        const h = await mountSeat();
        const split: ShortcutCatalogEntry = {
            id: "pane.split" as ShortcutCommandId,
            label: "Split",
            aliases: [],
            binding: {
                code: "Backslash", modifiers: [
                    "meta"
                ]
            },
            modified: false,
            conflicts: [],
            issue: null,
            keys: [
                "\u2318",
                "\\"
            ],
            aria: "Meta+\\"
        };
        await act(() => {
            h.runtime.ctx.locale.setLocale("en");
            h.catalog.set([
                split
            ]);
            h.controller.toggleExpanded();
            h.controller.split();
        });
        const anchor = element(h.view.container, "[data-dockkit-split-button]").parentElement!;
        await act(async () => await fireEvent.keyDown(anchor, {
            key: "Tab"
        }));
        await act(async () => await fireEvent.focus(anchor));
        expect(document.querySelector("[role=\"tooltip\"]")?.getAttribute("aria-label")).toBe("Two panes is the limit \u2318 \\");
        await act(() => {
            h.catalog.set([
                {
                    ...split,
                    binding: {
                        code: "KeyG", modifiers: [
                            "control"
                        ]
                    },
                    keys: [
                        "Ctrl",
                        "+",
                        "G"
                    ],
                    aria: "Control+G"
                }
            ]);
        });
        expect(document.querySelector("[role=\"tooltip\"]")?.getAttribute("aria-label")).toBe("Two panes is the limit Ctrl + G");
        await act(() => {
            h.catalog.set([
                {
                    ...split, binding: null, keys: [], aria: undefined
                }
            ]);
        });
        expect(document.querySelector("[role=\"tooltip\"]")?.textContent).toBe("Two panes is the limit");
    });
    it("advertises configured pane and page-close controls", async () => {
        const h = await mountSeat();
        const entry = (id: string): ShortcutCatalogEntry => ({
            id: id as ShortcutCommandId,
            label: id,
            aliases: [],
            binding: null,
            modified: true,
            conflicts: [],
            issue: null,
            keys: [
                "Ctrl",
                "G"
            ],
            aria: "Control+G"
        });
        await act(() => {
            h.catalog.set([
                "page.close",
                "pane.fullscreen.toggle",
                "sidebar.right.toggle"
            ].map(entry));
            h.controller.toggleExpanded();
        });
        for (const selector of [
            "[data-sidebar-right-mode]",
            "[data-sidebar-right-toggle]"
        ]) {
            expect(element(h.view.container, selector).getAttribute("aria-keyshortcuts")).toBe("Control+G");
        }
    });
    it("explains the two-pane limit and adds a guide only to a pane without one", async () => {
        const h = await mountSeat();
        // Expanding first seeds the left pane's guide; only the right pane will lack one.
        await act(() => {
            h.controller.toggleExpanded();
        });
        await h.open();
        const splitButtons = () => h.view.container.querySelectorAll<HTMLButtonElement>("[data-dockkit-split-button]");
        expect(splitButtons()).toHaveLength(1);
        await act(() => {
            h.controller.split();
        });
        expect(dockPaneIds(h.layout())).toHaveLength(2);
        const stored = h.instance.getSnapshot();
        await act(() => {
            expect(h.controller.split()).toBeUndefined();
        });
        expect(h.instance.getSnapshot()).toBe(stored);
        expect(splitButtons()).toHaveLength(2);
        expect([
            ...splitButtons()
        ].every((button) => button.hasAttribute("disabled"))).toBe(true);
        const right = dockPaneIds(h.layout())[1]!;
        await h.open("right.txt", {
            paneId: right
        });
        const guide = getPane(h.layout(), right).tabs.find((id) => h.layout().tabs[id]?.kind === "guide")!;
        await act(() => {
            h.actions.closeTab(SESSION, guide);
        });
        const add = element(h.view.container, "[data-dockkit-add-tab]");
        expect(add.closest("[data-dockkit-pane]")?.getAttribute("data-dockkit-pane")).toBe(right);
        await act(async () => await fireEvent.click(add));
        expect(getPane(h.layout(), right).tabs.filter((id) => h.layout().tabs[id]?.kind === "guide")).toHaveLength(1);
        const closing = [
            ...getPane(h.layout(), right).tabs
        ];
        await act(() => {
            for (const tabId of closing)
                h.actions.closeTab(SESSION, tabId);
        });
        expect(dockPaneIds(h.layout())).toHaveLength(1);
        expect(splitButtons()).toHaveLength(1);
        expect(splitButtons()[0]?.disabled).toBe(false);
    });
});
describe("intentsFor \u2014 the kit's gestures as one session's store actions", () => {
    it("binds every intent to the session, and asks the navigation face for a guide on add", () => {
        const actions = {
            focusTab: vi.fn(),
            focusPane: vi.fn(),
            splitPane: vi.fn(),
            closeTab: vi.fn(),
            duplicateTab: vi.fn(),
            floatTab: vi.fn(),
            unfloatPane: vi.fn(),
            placeTab: vi.fn(),
            dropTab: vi.fn(),
            moveFloat: vi.fn(),
            resizeFloat: vi.fn(),
            resizeSplit: vi.fn()
        };
        const openTab = vi.fn();
        const intents = intentsFor(SESSION, actions as unknown as Parameters<typeof intentsFor>[1], openTab);
        const rect = {
            x: 1, y: 2, width: 300, height: 200
        };
        const TAB_1 = "tab-1" as TabId;
        const PANE_1 = "pane-1" as PaneId;
        const PANE_2 = "pane-2" as PaneId;
        const SPLIT_1 = "split-1" as SplitId;
        intents.focusTab(TAB_1);
        intents.focusPane(PANE_1);
        intents.splitPane(PANE_1);
        intents.closeTab(TAB_1);
        intents.duplicateTab(TAB_1);
        intents.floatTab(TAB_1, rect);
        intents.unfloatPane(PANE_2);
        intents.placeTab(TAB_1, PANE_1, 0);
        intents.dropTab(TAB_1, PANE_1, "right");
        intents.moveFloat(PANE_2, 30, 40);
        intents.resizeFloat(PANE_2, rect);
        intents.resizeSplit(SPLIT_1, [
            0.3, 0.7
        ]);
        expect(actions.focusTab).toHaveBeenCalledWith(SESSION, TAB_1);
        expect(actions.focusPane).toHaveBeenCalledWith(SESSION, PANE_1);
        expect(actions.splitPane).toHaveBeenCalledWith(SESSION, PANE_1);
        expect(actions.closeTab).toHaveBeenCalledWith(SESSION, TAB_1);
        expect(actions.duplicateTab).toHaveBeenCalledWith(SESSION, TAB_1);
        expect(actions.floatTab).toHaveBeenCalledWith(SESSION, TAB_1, rect);
        expect(actions.unfloatPane).toHaveBeenCalledWith(SESSION, PANE_2);
        expect(actions.placeTab).toHaveBeenCalledWith(SESSION, TAB_1, PANE_1, 0);
        expect(actions.dropTab).toHaveBeenCalledWith(SESSION, TAB_1, PANE_1, "right");
        expect(actions.moveFloat).toHaveBeenCalledWith(SESSION, PANE_2, 30, 40);
        expect(actions.resizeFloat).toHaveBeenCalledWith(SESSION, PANE_2, rect);
        expect(actions.resizeSplit).toHaveBeenCalledWith(SESSION, SPLIT_1, [
            0.3, 0.7
        ]);
        // The add control is the guide opened by kind, in that pane, beside any guide elsewhere.
        intents.addTab(PANE_1);
        expect(openTab).toHaveBeenCalledWith("guide", {
            paneId: PANE_1, revealIfOpened: false
        });
    });
});
it("keeps a resource tab and reports a synchronous cleanup failure from its close button", async () => {
    const h = await mountSeat();
    const tab = await h.open("terminal");
    const failure = new Error("process still running");
    const release = h.controller.registerCloseHandler("text", () => {
        throw failure;
    });
    const logged = vi.spyOn(console, "error").mockImplementation(() => {
    });
    try {
        await act(async () => await fireEvent.click(element(h.view.container, `[data-dockkit-tab-close="${tab.id}"]`)));
        await expect.poll(() => logged.mock.calls).toEqual([
            [
                "Sidebar tab close failed:",
                failure
            ]
        ]);
        expect(h.layout().tabs[tab.id]).toBeDefined();
        release();
        await act(async () => await fireEvent.click(element(h.view.container, `[data-dockkit-tab-close="${tab.id}"]`)));
        expect(h.layout().tabs[tab.id]).toBeUndefined();
    }
    finally {
        logged.mockRestore();
        release();
    }
});
describe("the reveal glow", () => {
    it("marks the pane of a revealed tab already on screen, docked or floating, restarts on a repeat, and clears when the animation ends", async () => {
        const h = await mountSeat();
        const a = await h.open("a.txt");
        await h.open("b.txt");
        const marked = (): HTMLElement[] => [
            ...document.querySelectorAll<HTMLElement>("[data-sidebar-right-flash]")
        ];
        expect(marked()).toEqual([]);
        // Switching back to a background tab is the visible change and marks nothing.
        await h.open("a.txt");
        expect(marked()).toEqual([]);
        await h.open("a.txt");
        const pane = document.querySelector<HTMLElement>(`[data-dockkit-pane="${h.layout().activePaneId}"]`)!;
        expect(marked()).toEqual([
            pane
        ]);
        expect(pane.dataset.sidebarRightFlash).toBe("odd");
        await h.open("a.txt");
        expect(pane.dataset.sidebarRightFlash).toBe("even");
        await act(async () => await fireEvent.animationEnd(pane));
        expect(marked()).toEqual([]);
        await act(() => {
            h.controller.float(a.id);
        });
        await h.open("a.txt");
        const floating = document.querySelector<HTMLElement>("[data-dockkit-float]")!;
        expect(marked()).toEqual([
            floating
        ]);
        await act(async () => await fireEvent.animationEnd(floating));
        // An open that lands new content marks nothing.
        await h.open("c.txt");
        expect(marked()).toEqual([]);
    });
    it("plays each request once and only on screen: a hidden Session ends its glow and never replays it, and a later mount skips it", async () => {
        const h = await mountSeat();
        await h.open("a.txt");
        await h.open("b.txt");
        const marked = (): HTMLElement[] => [
            ...document.querySelectorAll<HTMLElement>("[data-sidebar-right-flash]")
        ];
        await h.open("b.txt");
        expect(marked()).toHaveLength(1);
        await act(() => {
            h.runtime.panelInfo.set({
                activePanelId: "other-panel" as MainPanelId
            });
        });
        expect(marked()).toEqual([]);
        await act(() => {
            h.runtime.panelInfo.set({
                activePanelId: null
            });
        });
        expect(marked()).toEqual([]);
        // A request whose Session is hidden in the same commit is dropped, not deferred.
        await act(() => {
            h.controller.openResource("dsh-resource://file/session/s-test/b.txt");
            h.runtime.panelInfo.set({
                activePanelId: "other-panel" as MainPanelId
            });
        });
        expect(marked()).toEqual([]);
        await act(() => {
            h.runtime.panelInfo.set({
                activePanelId: null
            });
        });
        expect(marked()).toEqual([]);
        // A second panel for the Session mounts after the request and leaves it unplayed.
        const again = await h.runtime.renderSlot("rightbar", {
            width: 420,
            viewportWidth: 1440,
            canShow: true
        });
        expect(again.container.querySelector("[data-dockkit-pane]")).not.toBeNull();
        expect(marked()).toEqual([]);
        // A new request still plays.
        await h.open("b.txt");
        expect(marked().length).toBeGreaterThan(0);
    });
});
