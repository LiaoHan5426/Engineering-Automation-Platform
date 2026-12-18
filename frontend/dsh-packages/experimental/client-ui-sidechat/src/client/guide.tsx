/** Right-Sidebar Start (guide) entry card and fixed-palette blue artwork for side conversations. */
import { defineComponent, h } from 'vue'
import type { PropType } from 'vue'
import type { ShortcutCatalogEntry, ShortcutCommandId } from '@deepseek-ai/dsh-client-shortcuts/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import { ShortcutKeys, type IconProps } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SidebarRightPlacement } from '@deepseek-ai/dsh-client-ui-sidebar-right-vue/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right-vue/client'
import type { InjectFace, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import css from './views.module.css'

/** Global shortcut command identifier for branching the on-screen Session into a side conversation. */
export const SIDECHAT_SHORTCUT_ID = 'sidechat.new' as ShortcutCommandId

/**
 * Fixed-palette 36x36 blue speech-bubble artwork for the right-Sidebar Start page card.
 */
export function SidechatGuideArtwork({ size = 36, className }: IconProps) {
  return h(
    'svg',
    {
      width: size,
      height: size,
      class: className,
      'aria-hidden': 'true',
      viewBox: '0 0 36 36',
      fill: 'none',
      xmlns: 'http://www.w3.org/2000/svg',
    },
    [
      h('path', { d: 'M12.1154 15.1442H22.5', stroke: '#708FF8', 'stroke-width': '2' }),
      h('path', { d: 'M12.1154 19.0385H17.3077', stroke: '#708FF8', 'stroke-width': '2' }),
      h('path', {
        d: 'M7.5646 22.9322C6.2086 20.5832 5.7469 17.8234 6.2644 15.161C6.782 12.4986 8.2439 10.1128 10.3812 8.4428C12.5184 6.7729 15.187 5.9313 17.8955 6.0731C20.6041 6.2148 23.1703 7.3303 25.1216 9.2141C27.073 11.0982 28.278 13.6241 28.5146 16.3264C28.7512 19.0287 28.0033 21.7255 26.4089 23.9201C24.8144 26.1147 22.4808 27.6593 19.8376 28.2693C17.6308 28.7787 15.3324 28.6079 13.2398 27.7963C12.4113 27.4751 11.7162 26.8146 10.8434 26.6474C9.8202 26.4517 8.5713 26.9299 6.9883 28.2693',
        stroke: '#708FF8',
        'stroke-width': '2',
      }),
    ],
  )
}

/** Shortcut catalog observable and fork launcher injected into {@link SidechatGuideEntry}. */
export interface SidechatGuideInjected {
  readonly hooks: {
    readonly shortcuts: ObservableSnapshot<readonly ShortcutCatalogEntry[]>
  }
  readonly openFromGuide: (sessionId: SessionId, placement: SidebarRightPlacement) => void
}

type GuideEntryProps = PropsRuntime<'sidebar.right.tab.guide.entry'> & InjectFace<SidechatGuideInjected>

/**
 * Right-Sidebar Start card that forks the enclosing Session into a new side conversation tab in the guide's place.
 */
export const SidechatGuideEntry = defineComponent({
  name: 'SidechatGuideEntry',
  props: {
    sessionId: { type: String as PropType<GuideEntryProps['sessionId']>, required: true },
    kind: { type: String as PropType<GuideEntryProps['kind']>, required: true },
    title: { type: String, required: true },
    description: { type: String, default: undefined },
    useTabInfo: { type: Function as PropType<GuideEntryProps['useTabInfo']>, required: true },
    useShortcuts: { type: Function as PropType<GuideEntryProps['useShortcuts']>, required: true },
    openFromGuide: { type: Function as PropType<GuideEntryProps['openFromGuide']>, required: true },
  },
  setup(props) {
    const shortcut = props.useShortcuts(entries => entries.find(entry => entry.id === SIDECHAT_SHORTCUT_ID))
    const { tab } = props.useTabInfo()
    const onPick = (): void => {
      props.openFromGuide(props.sessionId, { replaceTab: tab.id })
    }
    return () =>
      h(
        'button',
        {
          type: 'button',
          class: css.guideEntry,
          'data-sidebar-right-guide-entry': props.kind,
          'aria-keyshortcuts': shortcut.value?.aria,
          onClick: onPick,
        },
        [
          h('span', { class: css.guideIcon, 'aria-hidden': 'true' }, [
            SidechatGuideArtwork({ size: props.description === undefined ? 22 : 26 }),
          ]),
          h('span', { class: css.guideText }, [
            h('span', { class: css.guideTitle }, props.title),
            props.description !== undefined ? h('span', { class: css.guideDescription }, props.description) : null,
          ]),
          shortcut.value !== undefined && shortcut.value.keys.length > 0
            ? h(ShortcutKeys, { keys: shortcut.value.keys })
            : null,
        ],
      )
  },
})
