/** Read-only selection, navigation and copying. */
import { Fragment, h, ref } from 'vue'
import type { OfficeInteraction, OfficeInteractionContext } from './interaction.ts'
import { copyOfficeSelection, selectionNavigationKeys, useOfficeSelection } from './useOfficeSelection.tsx'
import css from './Selection.module.css'

/**
 * Bind selection and rich copying to the read-only textarea, canvas and viewport.
 */
export function usePreviewInteraction(context: OfficeInteractionContext): OfficeInteraction {
  const { documentType, t, send, request, action, inputQueue, playing, settling, renderFailure } = context
  const input = ref<HTMLTextAreaElement | null>(null)
  const focus = (): void => { input.value?.focus({ preventScroll: true }) }
  const selection = useOfficeSelection(context, focus)
  return {
    ...selection,
    focus,
    isInputTarget: target => target !== null && target === input.value,
    key: (event) => {
      if (settling.value || playing() || renderFailure() !== undefined) return
      const modifier = event.ctrlKey || event.metaKey
      if (modifier && event.key.toLowerCase() === 'a') {
        event.preventDefault()
        action(() => send.command({ command: 'SelectAll', arguments: {} }))
        return
      }
      if (modifier && event.key.toLowerCase() === 'c') {
        event.preventDefault()
        action(() => inputQueue.value.send(() => copyOfficeSelection(request)))
        return
      }
      const key = selectionNavigationKeys[event.key]
      if (key === undefined) return
      event.preventDefault()
      action(() =>
        send.input({
          op: 'key',
          type: 0,
          character: 0,
          key: event.key === 'Escape' ? key : key | (event.shiftKey ? 4096 : 0) | (modifier ? 8192 : 0) | (event.altKey ? 16384 : 0),
        }),
      )
    },
    overlay: () =>
      h(Fragment, null, [
        selection.overlay(),
        documentType() !== undefined && !playing()
          ? h('textarea', {
            ref: input,
            class: css.input,
            'aria-label': t('selection'),
            readonly: true,
            onPaste: (event: ClipboardEvent) => { event.preventDefault() },
            onCut: (event: ClipboardEvent) => { event.preventDefault() },
            onCopy: (event: ClipboardEvent) => {
              event.preventDefault()
              if (!settling.value && renderFailure() === undefined) {
                action(() => inputQueue.value.send(() => copyOfficeSelection(request)))
              }
            },
          })
          : null,
      ]),
  }
}
