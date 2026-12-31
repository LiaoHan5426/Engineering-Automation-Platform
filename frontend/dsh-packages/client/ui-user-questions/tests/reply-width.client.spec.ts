import { readFileSync } from 'node:fs'
import { expect, it } from 'vite-plus/test'

it('uses the same adaptive width and standalone fallback as chat bubbles', () => {
  const width = (path: string, selector: string) => {
    const css = readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const rule = css.split(`.${selector} {`)[1]?.split('}')[0]
    return rule?.match(/max-width:\s*([^;]+)/)?.[1]
  }
  const chat = width('../../ui-chat/src/client/chat/MessageItem.module.css', 'userStack')
  expect(chat).toContain('var(--dsh-chat-bubble-max-width,')
  expect(width('../src/client/QuestionReplyView.module.css', 'bubbleWidth')).toBe(chat)
})
