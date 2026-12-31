// @vitest-environment jsdom
import { expect, it, vi } from 'vite-plus/test'
import { pdfDocument } from './pdf-viewer-fixture.ts'
import { preloadPdf } from '../src/client/pdf/preload.ts'

vi.mock('pdfjs-dist', () => import('./pdf-viewer-fixture.ts'))

it('requests the first and bounded saved page together and measures rotated CSS width', async () => {
  const doc = pdfDocument(3, [300], [600], [90])
  const saved = await doc.getPage(3)
  const get = vi.spyOn(doc, 'getPage')
  const result = preloadPdf(doc, 9, new AbortController().signal)
  expect(get.mock.calls).toEqual([[1], [3]])
  expect(await result).toEqual({ width: 800, initialPage: saved })
})

it('does not duplicate the first request and rejects an unreadable first page', async () => {
  const doc = pdfDocument()
  const get = vi.spyOn(doc, 'getPage').mockRejectedValueOnce(new Error('invalid PDF'))
  await expect(preloadPdf(doc, 1, new AbortController().signal)).rejects.toThrow('invalid PDF')
  expect(get.mock.calls).toEqual([[1]])
})

it('keeps a readable document open if only the restored page fails', async () => {
  const doc = pdfDocument()
  const first = await doc.getPage(1)
  vi.spyOn(doc, 'getPage').mockResolvedValueOnce(first).mockRejectedValueOnce(new Error('corrupt page'))
  expect(await preloadPdf(doc, 2, new AbortController().signal)).toEqual({ width: 1000, initialPage: 'failed' })
})

it('does not start or publish a load after its tab lifetime ends', async () => {
  const doc = pdfDocument()
  const get = vi.spyOn(doc, 'getPage')
  const tab = new AbortController()
  const result = preloadPdf(doc, 2, tab.signal)
  tab.abort()
  await expect(result).rejects.toMatchObject({ name: 'AbortError' })
  await expect(preloadPdf(doc, 2, tab.signal)).rejects.toMatchObject({ name: 'AbortError' })
  expect(get.mock.calls).toEqual([[1], [2]])
})
