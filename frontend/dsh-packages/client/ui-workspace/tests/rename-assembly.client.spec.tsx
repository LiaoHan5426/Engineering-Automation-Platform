// @vitest-environment jsdom
import { h as vueH, Fragment, defineComponent } from "vue";
import { apply as applyMenus, inject as injectMenus } from "@deepseek-ai/dsh-client-ui-context-menu-vue/client";
import { syncedConfig } from "@deepseek-ai/dsh-client-test-runtime";
import { createSnapshotStore } from "@deepseek-ai/dsh-client-store";
/**
 * The session-rename assembly chain on SlotTestRuntime (real apply, real
 * WorkspaceBrowser occupying the sidebar hole, the shipped row actions and
 * the overlay surfaces registered by the same apply): row menu → rename
 * request → the `shell.overlay` dialog → the injected renameSession hop
 * (sessions.binding → ISession.rename) → on the accepted unary response the
 * dialog closes and the row re-labels from the list state — no push-frame
 * wait. Coverage split: the real Loader/Web e2e
 * (apps/web/tests/client-plugin-live.e2e.ts, with the ARIA golden under
 * apps/web/tests/expected/client-plugin-live/) pins the full-app menu;
 * the verb's wire behavior stays with the Session Controller client package
 * (session.spec.ts#rename), the entries' own arms with
 * session-actions.client.spec, the row's list rendering with rows.client.spec.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { act, cleanup, fireEvent, waitFor, within } from "./vue-render.client.ts";
import type { ISession } from "@deepseek-ai/dsh-api-session-controller/client";
import type { WorkspaceId } from "@deepseek-ai/dsh-api-workspace-controller/client";
import { SessionSeq, type SessionId } from "@deepseek-ai/dsh-session/types";
import type { PropsRenderSlots, PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client";
import { RemoteError, SlotTestRuntime, usePinnedBrowserLanguages } from "@deepseek-ai/dsh-client-test-runtime";
import { LocaleRuntime } from "@deepseek-ai/dsh-client-locale/client";
import { MenuItemButton } from "@deepseek-ai/dsh-client-ui-primitives/client";
import { apply, inject } from "@deepseek-ai/dsh-client-ui-workspace-vue/client";
import { SECTION_HOOK_CONTEXT, SECTION_INJECT } from "./section-scroller.client.ts";
// The service reads its initial locale from the browser; these specs assert
// the shipped Chinese copy, so they state the browser they assume.
usePinnedBrowserLanguages("zh-CN");
const SID = "s1" as SessionId;
afterEach(cleanup);
beforeEach(() => {
    localStorage.clear();
});
/** Runtime with the locale face installed (the browser entry declares `locale:` — zh default backs the t seat). */
async function createRuntime(): Promise<SlotTestRuntime> {
    const runtime = await SlotTestRuntime.create();
    runtime.ctx.provide("shortcuts", {
        register: () => () => {
        }, catalog: createSnapshotStore([])
    });
    runtime.ctx.provide("layout", {
        selectPanel: vi.fn(),
        beginNavigation: () => new AbortController().signal
    });
    runtime.releaseWorkspaceSource();
    // The rename flow never picks a directory; the namespace only has to be there
    // for ui-workspace's inject to settle.
    const directoryPicker = {};
    runtime.remote.provideNamespaces({
        directoryPicker
    });
    const locale = new LocaleRuntime(runtime.ctx);
    runtime.ctx.provide("locale", locale);
    runtime.slots.installLocale(locale);
    await runtime.mount({
        inject: [
            ...injectMenus
        ], apply: applyMenus
    }, syncedConfig({
        resolutionTimeoutMs: 1000
    }));
    return runtime;
}
/** Test-owned shell role: declares and renders the browsing region and the frame-wide overlay list. */
type FrameProps = PropsRenderSlots<"sidebar.workspaces" | "shell.overlay">;
function SidebarFrame({ renderSlot }: FrameProps) {
    return vueH(Fragment, {}, [
        renderSlot("sidebar.workspaces", {
            wide: true, expandSidebar: () => {
            }
        }, {
            hookContext: SECTION_HOOK_CONTEXT
        }),
        renderSlot("shell.overlay", {})
    ]);
}
/** Declare the sidebar hole and the overlay list the rename dialog and the row notices mount in. */
async function declareFrame(runtime: SlotTestRuntime): Promise<void> {
    await runtime.root.declare({
        "sidebar.workspaces": {
            kind: "single", scope: "root", inject: SECTION_INJECT
        },
        "shell.overlay": {
            kind: "list", scope: "root"
        }
    } as never, SidebarFrame as never);
}
/** One Workspace holding the fixture Session. */
async function seedWorkspace(runtime: SlotTestRuntime): Promise<void> {
    await runtime.workspaces.update((draft) => {
        draft.items = [
            {
                workspaceId: "w1" as WorkspaceId,
                title: "alpha",
                path: "/w/alpha",
                sessionIds: [
                    SID
                ],
                createdAt: "2026-01-01T00:00:00.000Z",
                updatedAt: "2026-01-01T00:00:00.000Z"
            }
        ] as never;
    });
}
describe("session rename through the assembled browser", () => {
    it("renders independently registered Session actions in declared order", async () => {
        const runtime = await createRuntime();
        const selected = vi.fn();
        await runtime.sessions.add({
            id: SID,
            summary: {
                title: "Persisted title", displayTitle: "Session title", cwd: "/w/alpha"
            },
            session: {
                rename: vi.fn()
            }
        });
        await runtime.sessions.retainFor(runtime.ctx, SID, {
            source: "mainView", facets: {
                conversation: true
            }
        }).ready;
        await seedWorkspace(runtime);
        await declareFrame(runtime);
        await runtime.mount({
            inject: [
                ...inject
            ], apply
        }, syncedConfig({
            recentViewLimit: 10
        }));
        const registerAction = (id: string, order: number, priority: number, label: string) => {
            runtime.slots.register({
                name: "sidebar.workspaces.session.menu.item", id, order, priority
            }, defineComponent((props: PropsRuntime<"sidebar.workspaces.session.menu.item">) => {
                const [, setMenuOpen] = props.useMenuOpenState().value;
                return () => vueH(MenuItemButton, {
                    separatorBefore: order === 500,
                    onSelect: () => {
                        setMenuOpen(false);
                        selected(id, props.sessionId, props.displayTitle);
                    }
                }, {
                    default: () => [
                        label
                    ]
                });
            }, {
                props: [
                    "sessionId",
                    "displayTitle",
                    "useMenuOpenState"
                ]
            }));
        };
        registerAction("export", 500, -1, "Export action");
        registerAction("last", 700, -2, "Last action");
        const view = runtime.renderRoot();
        const row = (await view.findByText("Persisted title")).closest("[role=\"treeitem\"]")!;
        const trigger = within(row as HTMLElement).getByLabelText("\u4F1A\u8BDD\u201CPersisted title\u201D\u7684\u64CD\u4F5C");
        await fireEvent.click(trigger);
        await view.findByRole("menuitem", {
            name: "\u7F6E\u9876\u4F1A\u8BDD"
        });
        expect(view.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
            "\u7F6E\u9876\u4F1A\u8BDD",
            "\u91CD\u547D\u540D",
            "\u6807\u4E3A\u672A\u8BFB",
            "\u5206\u53C9\u4F1A\u8BDD",
            "\u590D\u5236 Session ID",
            "Export action",
            "Last action",
            "\u5F52\u6863\u4F1A\u8BDD"
        ]);
        expect(view.getAllByRole("separator")).toHaveLength(3);
        const last = view.getByRole("menuitem", {
            name: "Last action"
        });
        const exportRow = view.getByRole("menuitem", {
            name: "Export action"
        });
        trigger.focus();
        await fireEvent.keyDown(trigger, {
            key: "End"
        });
        const archive = view.getByRole("menuitem", {
            name: "\u5F52\u6863\u4F1A\u8BDD"
        });
        expect(document.activeElement).toBe(archive);
        await fireEvent.keyDown(archive, {
            key: "ArrowUp"
        });
        expect(document.activeElement).toBe(last);
        await fireEvent.keyDown(document.activeElement!, {
            key: "ArrowUp"
        });
        expect(document.activeElement).toBe(exportRow);
        await fireEvent.click(exportRow);
        expect(selected).toHaveBeenCalledWith("export", SID, "Persisted title");
        // The plugin row dismissed the menu through the bound open-state hook;
        // the list returns focus to the trigger.
        expect(view.queryByRole("menu")).toBeNull();
        await act(async () => {
            await Promise.resolve();
        });
        expect(document.activeElement).toBe(trigger);
        const writeText = vi.fn(async () => {
        });
        const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
        Object.defineProperty(navigator, "clipboard", {
            configurable: true, value: {
                writeText
            }
        });
        onTestFinished(() => {
            if (clipboard === undefined)
                Reflect.deleteProperty(navigator, "clipboard");
            else
                Object.defineProperty(navigator, "clipboard", clipboard);
        });
        await fireEvent.click(trigger);
        await fireEvent.click(await view.findByRole("menuitem", {
            name: "\u590D\u5236 Session ID"
        }));
        expect(view.queryByRole("menu")).toBeNull();
        expect(writeText).toHaveBeenCalledExactlyOnceWith(SID);
        await view.findByText("Session ID \u5DF2\u590D\u5236");
        await runtime.dispose();
    });
    it("renames via the row menu: binding.session.rename fires, the dialog closes, the row re-labels from the list", async () => {
        const runtime = await createRuntime();
        const rename = vi.fn<ISession["rename"]>(async (title) => ({
            ok: true,
            value: {
                title: title.trim().replace(/\s+/g, " "), seq: SessionSeq(7)
            }
        }));
        await runtime.sessions.add({
            id: SID,
            summary: {
                title: "\u65E7\u6807\u9898", displayTitle: "\u65E7\u6807\u9898", cwd: "/w/alpha"
            },
            session: {
                rename
            }
        });
        await runtime.sessions.retainFor(runtime.ctx, SID, {
            source: "mainView", facets: {
                conversation: true
            }
        }).ready;
        await seedWorkspace(runtime);
        await declareFrame(runtime);
        await runtime.mount({
            inject: [
                ...inject
            ], apply
        }, syncedConfig({
            recentViewLimit: 10
        }));
        const view = runtime.renderRoot();
        // The current session's group auto-expands; open the row's action menu.
        const row = (await view.findByText("\u65E7\u6807\u9898")).closest("[role=\"treeitem\"]")!;
        await fireEvent.click(within(row as HTMLElement).getByLabelText("\u4F1A\u8BDD\u201C\u65E7\u6807\u9898\u201D\u7684\u64CD\u4F5C"));
        await fireEvent.click(await view.findByRole("menuitem", {
            name: "\u91CD\u547D\u540D"
        }));
        // The rename row dismissed the menu; the dialog lives in the overlay list.
        expect(view.queryByRole("menu")).toBeNull();
        // The dialog seeds from the current title; submit a padded value.
        const input = (await view.findByLabelText("\u4F1A\u8BDD\u540D\u79F0")) as HTMLInputElement;
        expect(input.value).toBe("\u65E7\u6807\u9898");
        await fireEvent.change(input, {
            target: {
                value: "  \u5206\u53C9  \u5B9E\u9A8C\u8BB0\u5F55  "
            }
        });
        await fireEvent.click(view.getByRole("button", {
            name: "\u91CD\u547D\u540D"
        }));
        // The injected hop reached the session face with the edge-trimmed draft
        // (the dialog trims edges; interior normalization is host-side).
        await waitFor(() => {
            expect(rename).toHaveBeenCalledWith("\u5206\u53C9  \u5B9E\u9A8C\u8BB0\u5F55");
        });
        // Acceptance closes the dialog without any push-frame wait.
        await waitFor(() => {
            expect(view.queryByLabelText("\u4F1A\u8BDD\u540D\u79F0")).toBeNull();
        });
        // The manager lands the unary echo in the list store (its own package
        // tests own that hop); the row re-labels from list state alone.
        await runtime.sessions.updateSummary(SID, {
            displayTitle: "\u5206\u53C9 \u5B9E\u9A8C\u8BB0\u5F55",
            title: "\u5206\u53C9 \u5B9E\u9A8C\u8BB0\u5F55"
        });
        await view.findByText("\u5206\u53C9 \u5B9E\u9A8C\u8BB0\u5F55");
        expect(view.queryByText("\u65E7\u6807\u9898")).toBeNull();
        await runtime.dispose();
    });
    it("a rejected rename keeps the dialog open with the error surfaced", async () => {
        const runtime = await createRuntime();
        const rename = vi.fn<ISession["rename"]>(async () => ({
            ok: false,
            error: new RemoteError("gateway/internal", "title write failed", {})
        }));
        await runtime.sessions.add({
            id: SID,
            summary: {
                title: "\u65E7\u6807\u9898", displayTitle: "\u65E7\u6807\u9898", cwd: "/w/alpha"
            },
            session: {
                rename
            }
        });
        await runtime.sessions.retainFor(runtime.ctx, SID, {
            source: "mainView", facets: {
                conversation: true
            }
        }).ready;
        await seedWorkspace(runtime);
        await declareFrame(runtime);
        await runtime.mount({
            inject: [
                ...inject
            ], apply
        }, syncedConfig({
            recentViewLimit: 10
        }));
        const view = runtime.renderRoot();
        await runtime.flush();
        const row = (await view.findByText("\u65E7\u6807\u9898")).closest("[role=\"treeitem\"]")!;
        await fireEvent.click(within(row as HTMLElement).getByLabelText("\u4F1A\u8BDD\u201C\u65E7\u6807\u9898\u201D\u7684\u64CD\u4F5C"));
        await fireEvent.click(await view.findByRole("menuitem", {
            name: "\u91CD\u547D\u540D"
        }));
        const input = await view.findByLabelText("\u4F1A\u8BDD\u540D\u79F0");
        await fireEvent.change(input, {
            target: {
                value: "\u65B0\u540D"
            }
        });
        await fireEvent.click(view.getByRole("button", {
            name: "\u91CD\u547D\u540D"
        }));
        // Failure: the injected hop rethrows the business error; the dialog
        // stays open with the alert and the row keeps its title.
        const alert = await view.findByRole("alert");
        expect(alert.textContent).toContain("title write failed");
        expect(view.getByLabelText("\u4F1A\u8BDD\u540D\u79F0")).toBeTruthy();
        expect(view.getByText("\u65E7\u6807\u9898")).toBeTruthy();
        await runtime.dispose();
    });
});
