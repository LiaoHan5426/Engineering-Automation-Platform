// @vitest-environment jsdom
import { expect, it, vi } from 'vite-plus/test'
import { createApp, h, nextTick, ref } from 'vue'
import { SIDEBAR_DRAWER_BREAKPOINT } from '@deepseek-ai/dsh-client-ui-layout-vue/src/client/columns.ts'
import { RightbarRoot } from '../src/client/shell/RightbarRoot.tsx'

it('reports drawer transitions without a mounted Session or redundant width notifications', async () => {
  const reportAutoFullscreen = vi.fn()
  const width = ref(1440)
  const root = document.createElement('div')
  const app = createApp(() => h(RightbarRoot, {
    usePanelInfo: () => ref(true), useViews: () => ref([]), reportAutoFullscreen,
    width: 420, viewportWidth: width.value, canShow: true,
  } as never))
  app.mount(root)
  try {
    expect(root.childElementCount).toBe(0)
    expect(reportAutoFullscreen.mock.calls).toEqual([[false]])
    for (const value of [SIDEBAR_DRAWER_BREAKPOINT - 1, 500, SIDEBAR_DRAWER_BREAKPOINT]) {
      width.value = value
      await nextTick()
    }
    expect(reportAutoFullscreen.mock.calls).toEqual([[false], [true], [false]])
  } finally { app.unmount() }
})
