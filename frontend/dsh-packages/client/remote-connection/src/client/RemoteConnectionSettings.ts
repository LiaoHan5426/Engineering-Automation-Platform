/** One settings navigation entry owning the Remote connection panel and appended options. */
import { defineComponent, h, watch } from 'vue'
import type { PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from './slots.ts'
import css from './RemoteConnectionSection.module.css'

type Props = PropsRuntime<'settings.section'> & PropsRenderSlots<'settings.remoteConnection.content' | 'settings.remoteConnection.extensions'> & {
  visit: () => () => void
}

/**
 * Render the selected panel followed by independently registered options.
 * @param props - Settings close action, login-link lifetime, and the owned slot renderer.
 * @returns The active Remote connection panel and its extensions.
 */
export const RemoteConnectionSettings = defineComponent((props: Props) => {
  watch(() => props.visit, (visit, _previous, onCleanup) => {
    onCleanup(visit())
  }, { immediate: true, flush: 'post' })
  return () => h('div', { class: css.settings }, [
    props.renderSlot('settings.remoteConnection.content', { close: props.close }),
    props.renderSlot('settings.remoteConnection.extensions', { close: props.close }),
  ])
}, {
  name: 'RemoteConnectionSettings',
  props: ['close', 'renderSlot', 'visit'],
})
