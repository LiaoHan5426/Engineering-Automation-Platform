import type { SidebarRightTabInfo } from "@deepseek-ai/dsh-client-ui-sidebar-right-vue/client";
import type { PaneId } from "@deepseek-ai/dsh-client-ui-dockkit/client";
import type { SessionId } from "@deepseek-ai/dsh-session/types";
// @vitest-environment jsdom
/** PDF controls and stale-completion guards with real tab view state and controlled document loads. */
import { responsiveHooks, themeHooks } from "@deepseek-ai/dsh-client-test-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { h as vueH, computed, shallowRef, defineComponent, nextTick } from "vue";
import {
  act as actNative,
  cleanup,
  render as renderNative,
} from "../../../test-support/client-runtime/src/vue-test.ts";
import { fireEvent as domEvent, screen } from "@testing-library/dom";
const act = async (run: Parameters<typeof actNative>[0]) => {
  await actNative(run);
  for (let i = 0; i < 8; i++) {
    await Promise.resolve();
    await nextTick();
  }
};
const render = async (...args: Parameters<typeof renderNative>) => {
  const view = renderNative(...args);
  await nextTick();
  return view;
};
const fireEvent = {
  async click(...args: Parameters<typeof domEvent.click>) {
    await nextTick();
    const result = domEvent.click(...args);
    await nextTick();
    return result;
  },
  async mouseDown(...args: Parameters<typeof domEvent.mouseDown>) {
    await nextTick();
    const result = domEvent.mouseDown(...args);
    await nextTick();
    return result;
  },
  async keyDown(...args: Parameters<typeof domEvent.keyDown>) {
    await nextTick();
    const result = domEvent.keyDown(...args);
    await nextTick();
    return result;
  },
  async wheel(...args: Parameters<typeof domEvent.wheel>) {
    await nextTick();
    const result = domEvent.wheel(...args);
    await nextTick();
    return result;
  },
};
import { bindSnapshotSelector, makeTranslate } from "@deepseek-ai/dsh-client-test-runtime";
import type { TabId } from "@deepseek-ai/dsh-client-ui-dockkit/client";
import type { openPdf } from "../src/client/pdf/runtime.ts";
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { mockResize, pdfDocument, PDFViewer } from './pdf-viewer-fixture.ts'

const open = vi.hoisted(() => vi.fn<typeof openPdf>())
vi.mock('../src/client/pdf/runtime.ts', () => ({ openPdf: open }))
vi.mock('pdfjs-dist', () => import('./pdf-viewer-fixture.ts'))
vi.mock('pdfjs-dist/web/pdf_viewer.mjs', () => import('./pdf-viewer-fixture.ts'))
import { PdfBody } from "../src/client/pdf/pdf.tsx";
import { createPdfStore } from "../src/client/pdf/store.ts";
import { en, zh } from "../src/client/pdf/locales.ts";
import { LoadingIndicator } from "../src/client/LoadingIndicator.tsx";
import { PdfWorkerFailure } from "../src/client/pdf/errors.ts";
import { ZoomViewport } from '../src/client/zoom/ZoomViewport.tsx'
let resize: ReturnType<typeof mockResize>
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(524)
  resize = mockResize()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  PDFViewer.created.mockClear()
  open.mockReset()
})

function nextLoad() {
  const pending = Promise.withResolvers<PDFDocumentProxy>()
  const dispose = vi.fn(async () => {})
  open.mockReturnValueOnce({ document: pending.promise, dispose })
  return {
    ...pending, dispose,
    async show(document = pdfDocument()) {
      await act(async () => { pending.resolve(document) })
      return PDFViewer.created.mock.lastCall![0]
    },
  }
}

function unexpectedFrameworkRead(): never {
  throw new Error("preview fixture accessed an unused framework capability");
}
function makeTabInfo(id: TabId, signal: AbortSignal): SidebarRightTabInfo {
  return {
    sidebar: { expanded: true, fullscreen: false },
    panel: { id: "preview-pane" as PaneId, isFloating: false },
    tab: {
      id,
      kind: "document",
      contentId: "preview-document",
      title: "Preview",
      visible: true,
      navigation: { address: "preview-document", params: undefined, revision: 0 },
      signal,
      actions: {
        bindCommands: () => () => {},
        openResource: vi.fn(),
        openTab: vi.fn(),
        close: vi.fn(),
      },
    },
  };
}
function harness() {
  const instance = createPdfStore().create();
  const controller = new AbortController();
  const committed = shallowRef(true);
  const tabId = "pdf-tab" as TabId;
  const useStore = bindSnapshotSelector(instance);
  const scrollportRef = vi.fn();
  const View = defineComponent(
    (viewProps: { data?: string; kind?: "bytes" | "text"; t?: ReturnType<typeof makeTranslate> }) => {
      const bytes = computed(() => new TextEncoder().encode(viewProps.data ?? "one"));
      const tabInfo = computed(() => {
        if (!committed.value) throw new Error("tab is no longer committed");
        return makeTabInfo(tabId, controller.signal);
      });
      const retainTab = vi.fn();
      return () =>
        vueH(PdfBody, {
          ...responsiveHooks(),
          ...themeHooks(),
          useSession: unexpectedFrameworkRead,
          useProjection: unexpectedFrameworkRead,
          useAccess: unexpectedFrameworkRead,
          useConversation: unexpectedFrameworkRead,
          useChat: unexpectedFrameworkRead,
          useRemoteAccess: unexpectedFrameworkRead,
          useInput: unexpectedFrameworkRead,
          inputActions: {
            insertQuote: unexpectedFrameworkRead,
            captureInsertion: unexpectedFrameworkRead,
            insertText: unexpectedFrameworkRead,
            setDraft: unexpectedFrameworkRead,
            persistDraft: unexpectedFrameworkRead,
            addAttachments: unexpectedFrameworkRead,
            removeAttachment: unexpectedFrameworkRead,
            pruneAttachments: unexpectedFrameworkRead,
            submit: unexpectedFrameworkRead,
          },
          useSessions: unexpectedFrameworkRead,
          useSessionRetainInfo: unexpectedFrameworkRead,
          useSessionAccess: unexpectedFrameworkRead,
          usePanelInfo: unexpectedFrameworkRead,
          useContextMenu: unexpectedFrameworkRead,
          useWorkspaces: unexpectedFrameworkRead,
          useWorkspaceAccess: unexpectedFrameworkRead,
          sessionId: "pdf-session" as SessionId,
          addResource: vi.fn(),
          setResources: vi.fn(),
          useResource: unexpectedFrameworkRead,
          resourceAddress: "dsh-resource://file/session/s/report.pdf",
          content:
            viewProps.kind === "text"
              ? { kind: "text", text: "", pages: [], eof: true }
              : { kind: "bytes", data: bytes.value },
          wrap: false,
          useTabInfo: () => tabInfo,
          useStore,
          actions: instance.actions,
          retainTab,
          t: viewProps.t ?? makeTranslate(en),
          loading: vueH(LoadingIndicator, { label: en.loading }),
          scrollportRef,
          ZoomViewport,

        } satisfies InstanceType<typeof PdfBody>["$props"]);
    },
    { props: ["data", "kind", "t"] },
  );
  return { instance, controller, committed, tabId, scrollportRef, View };
}
function expectDisposed(viewer: PDFViewer, load: ReturnType<typeof nextLoad>): void {
  expect(viewer.setDocument).toHaveBeenLastCalledWith(null)
  expect(load.dispose).toHaveBeenCalledOnce()
  expect(viewer.setDocument.mock.invocationCallOrder.at(-1)).toBeLessThan(load.dispose.mock.invocationCallOrder[0]!)
}

describe("PDF body", () => {
  it("releases a pending session on tab abort without waiting for unmount", async () => {
    const h = harness();
    const pending = nextLoad();
    const view = await render(vueH(h.View, null));
    h.controller.abort();
    expect(pending.dispose).toHaveBeenCalledOnce();
    await act(async () => { pending.reject(new Error('late failure')); });
    expect(screen.queryByRole('alert')).toBeNull();
    view.unmount();
    expect(pending.dispose).toHaveBeenCalledOnce();
  });
  it("disposes a PDF after its committed tab is removed and preferences publish", async () => {
    const h = harness();
    h.instance.actions.position(h.tabId, { page: 2 });
    const pending = nextLoad();
    const view = await render(vueH(h.View, null));
    await act(() => {
      h.committed.value = false;
      h.instance.actions.forget(h.tabId);
      view.unmount();
    });
    expect(pending.dispose).toHaveBeenCalledOnce();
  });
  it("reports non-byte contents without starting PDF.js", async () => {
    const h = harness();
    await render(vueH(h.View, { kind: "text" }));
    expect(screen.getByRole("alert").textContent).toBe(en.unsupported);
    expect(open).not.toHaveBeenCalled();
  });
  it("does not start a load for a tab record that has already ended", async () => {
    const h = harness();
    h.controller.abort();
    await render(vueH(h.View, null));
    expect(open).not.toHaveBeenCalled();
  });
});
it('waits for the first page, keeps scroll ownership local, and labels all pages in the active locale', async () => {
  const h = harness()
  const load = nextLoad()
  const view = await render(vueH(h.View, null))
  expect(screen.getByRole('status', { name: en.loading })).toBeTruthy()
  expect(screen.getByRole('status').hasAttribute('data-document-loading')).toBe(true)
  expect(screen.getByRole('status').querySelector('[data-state="ongoing"]')).not.toBeNull()
  const first = Promise.withResolvers<PDFPageProxy>()
  const source = pdfDocument()
  const page = await source.getPage(1)
  vi.spyOn(source, 'getPage').mockReturnValueOnce(first.promise)
  await act(async () => { load.resolve(source) })
  expect(screen.getByRole('status', { name: en.loading })).toBeTruthy()
  expect(PDFViewer.created).not.toHaveBeenCalled()
  await act(async () => { first.resolve(page) })
  const viewer = PDFViewer.created.mock.lastCall![0]
  expect(view.container.querySelector('[data-pdf-preview]')).toBe(viewer.options.viewer)
  expect(viewer.document?.numPages).toBe(3)
  expect(viewer.options.viewer.parentElement).toBe(viewer.container)
  expect(h.scrollportRef).not.toHaveBeenCalled()
  expect(screen.getByRole('toolbar', { name: 'Zoom controls' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Choose zoom' }).textContent).toContain('50%')
  expect(viewer.preset).not.toHaveBeenCalled()
  viewer.initialize()
  expect(viewer.preset).toHaveBeenCalledExactlyOnceWith(0.5)
  expect(screen.getAllByRole('region').map(node => node.getAttribute('aria-label')))
    .toEqual(['PDF page 1', 'PDF page 2', 'PDF page 3'])
  await view.rerender(vueH(h.View, {t:makeTranslate(zh)}))
  expect(screen.getByRole('region', { name: 'PDF 第 2 页' })).toBe(viewer.getPageView(1).div)
  view.unmount()
  expectDisposed(viewer, load)
})

it('fits on resize until a scale is chosen, commits Fit width (including sub-10% ultra-wide pages), and anchors Ctrl+wheel', async () => {
  const h = harness()
  const load = nextLoad()
  await render(vueH(h.View, null))
  const viewer = await load.show(pdfDocument(2, [750, 5250]))
  const node = viewer.container
  viewer.initialize()
  await act(async () => { await viewer.loadPages() })
  vi.useFakeTimers()
  const menu = screen.getByRole('button', { name: 'Choose zoom' })
  async function changeWidth(value: number) {
    Object.defineProperty(node, 'clientWidth', { configurable: true, value })
    await act(() => { resize(node) })
  }
  await changeWidth(350)
  expect(viewer.currentScale).toBe(0.326)
  await changeWidth(524)
  expect(viewer.currentScale).toBe(0.5)

  // Fit width locks in the fixed scale of the page crossing the pane midpoint, including <10% ultra-wide pages.
  const secondTop = vi.spyOn(viewer.getPageView(1).div, 'offsetTop', 'get').mockReturnValue(0)
  await fireEvent.click(menu)
  await fireEvent.click(screen.getByRole('menuitem', { name: 'Fit width' }))
  expect(viewer.currentScale).toBeCloseTo(500 / 7000)
  expect(menu.textContent).toContain('7%')
  expect(h.instance.getSnapshot().byTab[h.tabId]?.zoom).toEqual({ kind: 'fixed', scale: 500 / 7000 })
  await changeWidth(1024)
  expect(viewer.currentScale).toBeCloseTo(500 / 7000)
  secondTop.mockReturnValue(5000)

  // Preset selection and Ctrl+wheel offset anchoring update scale without redundant redraws.
  await fireEvent.click(menu)
  await fireEvent.click(screen.getByRole('menuitem', { name: '150%' }))
  expect(viewer.currentScale).toBe(1.5)
  viewer.preset.mockClear()
  expect(await fireEvent.wheel(node, { deltaY: 40 })).toBe(true)
  expect(viewer.updateScale).not.toHaveBeenCalled()
  Object.defineProperties(node, { offsetLeft: { value: 15 }, offsetTop: { value: 8 } })
  vi.spyOn(node, 'getBoundingClientRect').mockReturnValue(new DOMRect(210, 100, 524, 400))
  await fireEvent.wheel(node, { ctrlKey: true, deltaY: -10, clientX: 250, clientY: 170 })
  expect(viewer.updateScale).toHaveBeenCalledExactlyOnceWith({ scaleFactor: 1.66 / 1.5, origin: [55, 78], drawingDelay: 400 })
  await act(() => { vi.advanceTimersByTime(120) })
  expect(h.instance.getSnapshot().byTab[h.tabId]?.zoom).toEqual({ kind: 'fixed', scale: 1.66 })
  expect(viewer.preset).not.toHaveBeenCalled()
})

it('keeps the chosen scale when Fit width is chosen before a hidden pane has a viewer to measure', async () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(0)
  const h = harness()
  h.instance.actions.zoom(h.tabId, { kind: 'fixed', scale: 1.5 })
  const load = nextLoad()
  await render(vueH(h.View, null))
  await act(async () => { load.resolve(pdfDocument()) })
  expect(PDFViewer.created).not.toHaveBeenCalled()
  await fireEvent.click(screen.getByRole('button', { name: 'Choose zoom' }))
  await fireEvent.click(screen.getByRole('menuitem', { name: 'Fit width' }))
  expect(h.instance.getSnapshot().byTab[h.tabId]?.zoom).toEqual({ kind: 'fixed', scale: 1.5 })
})

it('remembers the PDF reading anchor and preloads the saved target page across remounts and reloads, including when damaged', async () => {
  const h = harness()
  const first = nextLoad()
  const view = await render(vueH(h.View, null))
  const viewer = await first.show(pdfDocument(3, [750, 1500, 750]))
  viewer.initialize()
  viewer.container.scrollTop = 240
  viewer.container.scrollLeft = 90
  await act(() => { viewer.options.eventBus.dispatch('updateviewarea', { location: { pageNumber: 2, top: 610, left: 140 } }) })
  expect(h.instance.getSnapshot().byTab[h.tabId]?.position).toEqual({ page: 2, top: 610, left: 140 })
  view.unmount()

  const second = nextLoad()
  const remounted = await render(vueH(h.View, null))
  const restored = await second.show(pdfDocument(3, [750, 1500, 750]))
  restored.initialize()
  expect(restored.currentPageNumber).toBe(2)
  expect(restored.getPageView(1).pdfPage).not.toBeNull()

  const reloadDoc = pdfDocument(3)
  const realGetPage = reloadDoc.getPage.bind(reloadDoc)
  vi.spyOn(reloadDoc, 'getPage').mockImplementation(async (page) => {
    if (page === 2) throw new Error('corrupt reloaded page')
    return realGetPage(page)
  })
  const third = nextLoad()
  await remounted.rerender(vueH(h.View, { data: "reloaded" }))
  const damaged = await third.show(reloadDoc)
  damaged.initialize()
  expect(damaged.getPageView(1).div.hasAttribute('data-pdf-page-failed')).toBe(true)
  expect(damaged.getPageView(1).div.getAttribute('aria-label')).toBe('PDF page 2 could not be displayed')
  expect(h.instance.getSnapshot().byTab[h.tabId]?.failedPages).toEqual([2])
})

it('surfaces document-level load, first-page, password, and Worker failures with retry while isolating single-page failures', async () => {
  const h = harness()
  const first = nextLoad()
  const view = await render(vueH(h.View, null))
  await act(async () => { first.reject(new Error('invalid PDF')) })
  expect(screen.getByRole('alert').textContent).toContain('Cannot display PDF: invalid PDF')

  // First-page non-Error rejection stays document-level without mounting PDFViewer.
  const brokenFirst = nextLoad()
  await fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  const brokenFirstDoc = pdfDocument(2)
  vi.spyOn(brokenFirstDoc, 'getPage').mockRejectedValueOnce('first page corrupt')
  await act(async () => { brokenFirst.resolve(brokenFirstDoc) })
  expect(screen.getByRole('alert').textContent).toContain('Cannot display PDF: first page corrupt')
  expect(PDFViewer.created).not.toHaveBeenCalled()

  // PasswordException uses localized password copy.
  const encrypted = nextLoad()
  await fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  const password = new Error('encrypted')
  password.name = 'PasswordException'
  await act(async () => { encrypted.reject(password) })
  expect(screen.getByRole('alert').textContent).toContain(en.password)

  // Healthy pages stay interactive when page 2/3 fail; fatal Worker failure and byte replacement clear failedPages.
  const live = nextLoad()
  await fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
  const viewer = await live.show(pdfDocument(3))
  viewer.initialize()
  await act(() => { viewer.options.eventBus.dispatch('pagerendered', { pageNumber: 2, error: 'bad stream' }) })
  expect(h.instance.getSnapshot().byTab[h.tabId]?.failedPages).toEqual([2])
  await view.rerender(vueH(h.View, {t:makeTranslate(zh)}))
  expect(viewer.getPageView(1).div.getAttribute('aria-label')).toBe('PDF 第 2 页无法显示')
  await act(() => { open.mock.calls[3]![2](new PdfWorkerFailure(new MessageEvent('messageerror'))) })
  expect(screen.getByRole('alert').textContent).toContain(zh.workerFailed)
  expect(h.instance.getSnapshot().byTab[h.tabId]?.failedPages).toBeUndefined()
  expectDisposed(viewer, live)

  const recovered = nextLoad()
  await fireEvent.click(screen.getByRole('button', { name: zh.retry }))
  const replacement = await recovered.show()
  replacement.initialize()
  expect(open.mock.calls[4]![0]).toBe(open.mock.calls[0]![0])
})

it('disposes independently across tabs and ignores superseded documents, late Worker errors, and aborted scale callbacks', async () => {
  const a = harness()
  const b = harness()
  const stale = nextLoad()
  const left = await render(vueH(a.View, null))
  const measuring = nextLoad()
  await left.rerender(vueH(a.View, { data: "second" }))
  const firstPage = Promise.withResolvers<PDFPageProxy>()
  const midDoc = pdfDocument()
  vi.spyOn(midDoc, 'getPage').mockReturnValueOnce(firstPage.promise)
  await act(async () => { measuring.resolve(midDoc) })
  const current = nextLoad()
  await left.rerender(vueH(a.View, { data: "third" }))
  const leftViewer = await current.show(pdfDocument(2))
  leftViewer.initialize()
  await act(async () => {
    stale.resolve(pdfDocument(99))
    open.mock.calls[0]![2](new PdfWorkerFailure(new ErrorEvent('error')))
    firstPage.resolve(await midDoc.getPage(1))
  })
  expect(screen.queryByRole('alert')).toBeNull()

  const rightLoad = nextLoad()
  await render(vueH(b.View, null))
  const rightViewer = await rightLoad.show()
  rightViewer.initialize()
  await act(() => { a.controller.abort() })
  expectDisposed(leftViewer, current)
  expect(stale.dispose).toHaveBeenCalledOnce()
  expect(measuring.dispose).toHaveBeenCalledOnce()
  leftViewer.options.eventBus.dispatch('pagerendered', { pageNumber: 2, error: 'late failure' })
  expect(a.instance.getSnapshot().byTab[a.tabId]?.failedPages).toBeUndefined()
  // Aborted tab ignores late zoom updates while sibling preview remains active.
  await act(() => { a.instance.actions.zoom(a.tabId, { kind: 'fixed', scale: 2 }) })
  rightViewer.container.scrollTop = 100
  await act(() => { rightViewer.options.eventBus.dispatch('updateviewarea', { location: { pageNumber: 3, top: 480, left: 0 } }) })
  expect(b.instance.getSnapshot().byTab[b.tabId]?.position).toEqual({ page: 3, top: 480 })
  expect(rightViewer.setDocument).not.toHaveBeenCalledWith(null)
  left.unmount()
})
