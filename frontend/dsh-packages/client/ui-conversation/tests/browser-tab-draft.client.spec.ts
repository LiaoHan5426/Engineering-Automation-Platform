import { expect, test } from 'vite-plus/test'
import { parseStoredDraft } from '../src/client/draft.ts'

test('restores the entire draft with a browser tab reference but rejects unknown kinds', () => {
  const tab = {
    source: 'browser', ref: 'tab-1', label: 'Docs', appearance: 'browser-tab',
    clipboardText: '@Docs', offset: 5, length: 5,
  }
  const draft = { text: 'read @Docs later', references: [tab] }
  expect(parseStoredDraft(draft)).toEqual(draft)
  expect(parseStoredDraft({ ...draft, references: [{ ...tab, appearance: 'unknown' }] })).toBeUndefined()
})
