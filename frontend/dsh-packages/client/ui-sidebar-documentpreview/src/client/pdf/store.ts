/** Restorable PDF viewing preferences; document objects and canvases remain component-local. */
import { defineStore, type EngineStoreHandle } from '@deepseek-ai/dsh-client-store'
import type { TabId } from '@deepseek-ai/dsh-client-ui-dockkit/client'
import type { ZoomPreference } from '../zoom/types.ts'

/** Reading anchor in unscaled PDF user-space points. */
export interface PdfPosition {
  readonly page: number
  readonly top?: number
  readonly left?: number
}

export interface PdfView {
  readonly position: PdfPosition
  readonly failedPages?: readonly number[]
  readonly zoom?: ZoomPreference
}

/** Page state isolated by the owning tab record. */
export interface PdfState {
  byTab: Record<TabId, PdfView>
}

type PdfActions = {
  failPage: (draft: PdfState, tabId: TabId, page: number) => void
  recoverPage: (draft: PdfState, tabId: TabId, page: number) => void
  clearFailedPages: (draft: PdfState, tabId: TabId) => void
  position: (draft: PdfState, tabId: TabId, position: PdfPosition) => void
  zoom: (draft: PdfState, tabId: TabId, zoom: ZoomPreference) => void
  forget: (draft: PdfState, tabId: TabId) => void
}

/**
 * Declare the last visible page and zoom preference isolated by tab identity.
 * @returns a store declaration instantiated by the document slot for each Session.
 */
export function createPdfStore(): EngineStoreHandle<PdfState, PdfActions> {
  return defineStore({
    init: (): PdfState => ({ byTab: {} }),
    actions: {
      position(draft, tabId, position) {
        const current = draft.byTab[tabId]?.position
        if (current?.page === position.page && current.top === position.top && current.left === position.left) return
        draft.byTab[tabId] = { ...draft.byTab[tabId], position }
      },
      /** @param draft - view state. @param tabId - owning tab. @param zoom - selected scale multiplier. */
      zoom: (draft, tabId: TabId, zoom: ZoomPreference) => {
        draft.byTab[tabId] = { position: { page: 1 }, ...draft.byTab[tabId], zoom }
      },
      failPage(draft, tabId, page) {
        const view = draft.byTab[tabId] ?? { position: { page: 1 } }
        const failed = view.failedPages ?? []
        if (!failed.includes(page)) draft.byTab[tabId] = { ...view, failedPages: [...failed, page].sort((a,b) => a-b) }
      },
      recoverPage(draft, tabId, page) {
        const view = draft.byTab[tabId]
        if (!view?.failedPages?.includes(page)) return
        const failedPages = view.failedPages.filter(value => value !== page)
        const { failedPages: _, ...rest } = view
        draft.byTab[tabId] = failedPages.length ? { ...rest, failedPages } : rest
      },
      clearFailedPages(draft, tabId) {
        const view = draft.byTab[tabId]
        if (!view?.failedPages) return
        const { failedPages: _, ...rest } = view
        draft.byTab[tabId] = rest
      },
      /** @param draft - view state. @param tabId - closed tab whose preferences are discarded. */
      forget: (draft, tabId: TabId) => {
        const remaining: PdfState['byTab'] = {}
        for (const [id, view] of Object.entries(draft.byTab) as [TabId, PdfView][]) {
          if (id !== tabId) remaining[id] = view
        }
        draft.byTab = remaining
      },
    },
  })
}

/** Store declaration used by the PDF body registration. */
export type PdfStore = ReturnType<typeof createPdfStore>
