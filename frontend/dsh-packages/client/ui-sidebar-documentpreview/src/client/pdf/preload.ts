import { PixelsPerInch, type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist'

/** The first page sets the fit width. A broken saved page must not fail the whole document. */
export async function preloadPdf(
  document: PDFDocumentProxy,
  savedPage: number,
  signal: AbortSignal,
): Promise<{ width: number; initialPage?: PDFPageProxy | 'failed' }> {
  signal.throwIfAborted()
  const target = Math.min(savedPage, document.numPages)
  const [first, initialPage] = await Promise.all([
    document.getPage(1),
    target > 1 ? document.getPage(target).catch(() => 'failed' as const) : undefined,
  ])
  signal.throwIfAborted()
  const { width } = first.getViewport({ scale: PixelsPerInch.PDF_TO_CSS_UNITS })
  return initialPage === undefined ? { width } : { width, initialPage }
}
