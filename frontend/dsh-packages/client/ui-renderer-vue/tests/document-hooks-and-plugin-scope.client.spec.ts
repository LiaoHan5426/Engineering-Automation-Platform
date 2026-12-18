import { Fragment, defineComponent, h, nextTick } from 'vue'
import { Context } from '@deepseek-ai/cordis'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { apply } from '../src/client/index.ts'
import { scopeStylesheet } from '../src/client/styles/style-scope.ts'

describe('ui-renderer-vue v0.3.0-rc.1 document hooks and [data-plugin] markers', () => {
  const cleanups: Array<() => void> = []

  afterEach(() => {
    while (cleanups.length > 0) cleanups.pop()?.()
  })

  it('provides useDocumentPortal and useDocumentViewport and stamps data-plugin markers', async () => {
    const ctx = new Context()
    ctx.provide('modules', {
      subscribeModules: () => () => {},
      activeRecords: () => [],
      resolveAsset: (r: string) => r,
    })

    const fiber = ctx.plugin({ apply })
    cleanups.push(() => { void fiber.dispose() })
    await fiber

    const emptySession = {
      getSnapshot: () => ({ key: undefined, hooks: {}, keyedHooks: {}, props: {} }),
      subscribe: () => () => {},
    }
    ctx.slots.installScope('session', {
      current: emptySession,
      bindingSource: () => emptySession,
      renderArea: (_binding, { children }) => h(Fragment, null, [children]),
    })

    const onKey = vi.fn()
    ctx.slots.register(
      { name: 'root' },
      defineComponent({
        props: ['useDocumentPortal', 'useDocumentViewport'],
        setup(props) {
          const Portal = props.useDocumentPortal()
          const viewport = props.useDocumentViewport()
          return () =>
            h('div', { 'data-viewport': `${viewport.value.width}x${viewport.value.height}` }, [
              h(Portal, { onKeyDown: onKey }, () => h('span', { 'data-portaled': 'yes' }, 'hello')),
            ])
        },
      }) as never,
    )

    const host = document.createElement('div')
    document.body.appendChild(host)
    cleanups.push(() => host.remove())

    const unmount = ctx.uiRenderer.mount(host)
    cleanups.push(unmount)
    await nextTick()

    const rootOutlet = host.querySelector('[data-slot="root"]')
    expect(rootOutlet).not.toBeNull()
    expect(rootOutlet?.hasAttribute('data-plugin')).toBe(true)

    const portalWrapper = document.body.querySelector('[data-document-portal]')
    expect(portalWrapper).not.toBeNull()
    expect(portalWrapper?.querySelector('[data-portaled="yes"]')?.textContent).toBe('hello')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(onKey).toHaveBeenCalledTimes(1)

    unmount()
    expect(document.body.querySelector('[data-document-portal]')).toBeNull()
  })

  it('wraps stylesheets in CSS @scope and rejects top-level @import', () => {
    if (!window.CSSScopeRule) {
      expect(() => scopeStylesheet(document, '@deepseek-ai/test', '.box { color: red; }')).toThrow(
        /style scoping requires CSS @scope support/,
      )
      return
    }
    const scoped = scopeStylesheet(document, '@deepseek-ai/test', '.box { color: red; }')
    expect(scoped).toContain('@scope ([data-plugin="@deepseek-ai/test"]) to ([data-plugin]:not([data-plugin="@deepseek-ai/test"]))')
    expect(() => scopeStylesheet(document, '@deepseek-ai/test', '@import "other.css"; .box {}')).toThrow('cannot check')
    const frame = document.body.appendChild(document.createElement('iframe'))
    cleanups.push(() => { frame.remove() })
    vi.spyOn(document.implementation, 'createHTMLDocument').mockReturnValue(frame.contentDocument!)
    expect(() => scopeStylesheet(document, '@deepseek-ai/test', '@import "other.css"; .box {}')).toThrow(
      /@import and @namespace need the top level/,
    )
    vi.restoreAllMocks()
  })
})
