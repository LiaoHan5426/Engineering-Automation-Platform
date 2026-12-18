/** Computer Use action row: a localized action label over one logged `cua` call's arguments and result. */
import { computed, defineComponent, Fragment, h, ref, watch } from 'vue'
import type { PropType, VNode } from 'vue'
import {
  DisclosureRow, IconCursorOutlineRegular, IconInspectOutlineRegular, IconKeyboardOutlineRegular, IconScreenshotOutlineRegular,
  IconSparkleRegular, IconWindowOutlineRegular, TextShimmer,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { MessageImageLoader, MessageImageSource } from '@deepseek-ai/dsh-client-ui-conversation-vue/client'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool-vue/client'
import { assertNever } from '@deepseek-ai/dsh-util-values'
import { cuaActionModel, type CuaActionDetail, type CuaActionKind, type CuaActionModel } from './action-model.ts'
import { keyChord, keyPlatformOf, modifiedLabel, type CuaKeyPlatform } from './key-notation.ts'
import type { NS } from './locales.ts'
import css from './ActionRow.module.css'

/** What the browser knows about the computer the Host controls. */
export interface CuaHostView {
  /** Operating system of the enabled provider; null until it is known, and for a provider without a keyboard notation. */
  platform: CuaKeyPlatform | null
}

/** Registrant-supplied observation behind the row's `useCuaHost` hook. */
export interface CuaActionRowFace {
  hooks: { cuaHost: SnapshotStore<CuaHostView> }
}

/** Keyed `cua` toolview props plus the action-row locale seat, the controlled computer's observation, and the image gallery Factory. */
export type CuaActionRowProps = ToolCallViewProps & PropsLocale<typeof NS> & InjectFace<CuaActionRowFace> & PropsRenderFactories

type StartedProps = Exclude<CuaActionRowProps, { phase: 'preparing' }>
type SettledBlock = Extract<CuaActionRowProps, { phase: 'result' }>['block']
/** A durable image reference as the gallery accepts it. */
type StoredImage = Extract<MessageImageSource, { attachment: unknown }>

const cursorIcon = () => h(IconCursorOutlineRegular, { size: 14 })
const keyboardIcon = () => h(IconKeyboardOutlineRegular, { size: 14 })
const screenshotIcon = () => h(IconScreenshotOutlineRegular, { size: 14 })
const windowIcon = () => h(IconWindowOutlineRegular, { size: 14 })
const genericIcon = () => h(IconSparkleRegular, { size: 14 })

const ACTION_ICONS: Readonly<Record<CuaActionKind, () => VNode>> = {
  click: cursorIcon, doubleClick: cursorIcon, rightClick: cursorIcon, middleClick: cursorIcon, mouseMove: cursorIcon,
  rightDoubleClick: cursorIcon, middleDoubleClick: cursorIcon, rightDoubleClickAndHold: cursorIcon, middleDoubleClickAndHold: cursorIcon,
  clickAndHold: cursorIcon, doubleClickAndHold: cursorIcon, rightClickAndHold: cursorIcon, middleClickAndHold: cursorIcon,
  mouseDown: cursorIcon, mouseUp: cursorIcon, rightMouseDown: cursorIcon, rightMouseUp: cursorIcon, middleMouseDown: cursorIcon, middleMouseUp: cursorIcon,
  drag: cursorIcon, rightDrag: cursorIcon, middleDrag: cursorIcon, scroll: cursorIcon, performAction: cursorIcon, selectText: cursorIcon,
  placeCursorBefore: cursorIcon, placeCursorAfter: cursorIcon,
  typeText: keyboardIcon, paste: keyboardIcon, pressKey: keyboardIcon, keyDown: keyboardIcon, keyUp: keyboardIcon, setValue: keyboardIcon,
  screenshot: screenshotIcon,
  getCapabilities: windowIcon, listApps: windowIcon, findApps: windowIcon, findAllApps: windowIcon, getApp: windowIcon, launchApp: windowIcon, activate: windowIcon,
  show: windowIcon, listWindows: windowIcon, getState: windowIcon, getAppState: windowIcon, getStateChanges: windowIcon, getAppStateChanges: windowIcon,
  listActions: windowIcon, getActionSchema: windowIcon,
}

/* v8 ignore next -- Non-expandable rows never invoke DisclosureRow's required toggle callback. */
const noop = (): void => undefined

function firstLine(text: string): string {
  const newline = text.indexOf('\n')
  return newline === -1 ? text : text.slice(0, newline)
}

/** Request JSON as the model wrote it, indented when it parses. */
function formatArguments(argsRaw: string): string {
  try {
    return JSON.stringify(JSON.parse(argsRaw), null, 2)
  } catch {
    return argsRaw
  }
}

/** Result content as text: a screenshot shows its name and size, never its attachment JSON. */
function resultText(block: SettledBlock, t: CuaActionRowProps['t']): string {
  const parts = block.content.map((item) => {
    if (item.type === 'text') return item.text
    if (item.type !== 'image') return JSON.stringify(item, null, 2)
    const { attachmentId, name, width, height, bytes } = item.attachment
    return `${name ?? attachmentId} (${t('row.imageSize', { width, height, bytes })})`
  })
  if (parts.length === 0 && block.error !== undefined) parts.push(`${block.error.name}: ${block.error.code}`)
  return parts.join('\n')
}

/** Stored images of a settled result, in result order. */
function resultImages(block: SettledBlock): readonly StoredImage[] {
  return block.content.flatMap(item => item.type === 'image' ? [{ attachment: item.attachment }] : [])
}

const IoCard = defineComponent({
  name: 'CuaIoCard',
  props: {
    argsRaw: { type: String, required: true },
    output: { type: String, required: true },
    failed: { type: Boolean, required: true },
    t: { type: Function as PropType<CuaActionRowProps['t']>, required: true },
  },
  setup(props) {
    const input = computed(() => formatArguments(props.argsRaw))
    return () =>
      h('div', { class: css.ioCard }, [
        props.argsRaw !== ''
          ? h('div', { class: css.ioSection }, [
            h('span', { class: css.ioLabel }, props.t('row.input')),
            h('span', { class: css.ioText }, input.value),
          ])
          : null,
        props.argsRaw !== '' && props.output !== ''
          ? h('span', { class: css.ioDivider, 'aria-hidden': 'true' })
          : null,
        props.output !== ''
          ? h('div', { class: css.ioSection }, [
            h('span', { class: css.ioLabel }, props.t('row.output')),
            h('span', { class: css.ioText, 'data-error': props.failed || undefined }, props.output),
          ])
          : null,
      ])
  },
})

function keyPlatform({ modifiers, detail }: CuaActionModel, host: CuaKeyPlatform | null): CuaKeyPlatform {
  const names = detail.type === 'keys' ? [...detail.modifiers, detail.key] : modifiers
  return keyPlatformOf(names) ?? host ?? 'windows'
}

function actionTitle(model: CuaActionModel, platform: CuaKeyPlatform, t: CuaActionRowProps['t']): string {
  return model.kind === undefined ? t('row.title') : modifiedLabel(model.modifiers, t(`action.${model.kind}`), platform)
}

function scrollText(lines: number, positive: 'up' | 'left', negative: 'down' | 'right', t: CuaActionRowProps['t']): string {
  if (lines === 0) return ''
  const count = Math.abs(lines)
  return t(`scroll.${lines > 0 ? positive : negative}.${count === 1 ? 'one' : 'other'}`, { count })
}

function detailText(detail: CuaActionDetail, platform: CuaKeyPlatform, t: CuaActionRowProps['t']): string {
  switch (detail.type) {
    case 'none': return ''
    case 'plain': return detail.text
    case 'text': return t('detail.quoted', { text: detail.text })
    case 'keys': return keyChord(detail.modifiers, detail.key, platform)
    case 'scroll': {
      const vertical = scrollText(detail.y, 'up', 'down', t)
      const horizontal = scrollText(detail.x, 'left', 'right', t)
      if (vertical === '' || horizontal === '') return vertical + horizontal
      return t('detail.pair', { first: vertical, second: horizontal })
    }
    /* v8 ignore next -- The action model produces only the closed detail union. */
    default: return assertNever(detail)
  }
}

const PreparingActionRow = defineComponent({
  name: 'PreparingActionRow',
  props: {
    toolName: { type: String, required: true },
    block: { type: Object as PropType<Extract<CuaActionRowProps, { phase: 'preparing' }>['block']>, required: true },
    useCuaHost: { type: Function as PropType<CuaActionRowProps['useCuaHost']>, required: true },
    t: { type: Function as PropType<CuaActionRowProps['t']>, required: true },
  },
  setup(props) {
    const hostPlatform = props.useCuaHost(host => host.platform)
    return () => {
      const model = cuaActionModel(props.block.args)
      const { kind } = model
      const platform = keyPlatform(model, hostPlatform.value)
      return h('div', { class: css.root, 'data-tool': props.toolName, 'data-state': 'preparing' }, [
        h('span', { class: css.visuallyHidden }, props.t('row.preparing')),
        h(DisclosureRow, {
          icon: (kind === undefined ? genericIcon : ACTION_ICONS[kind])(),
          title: actionTitle(model, platform, props.t),
          open: false,
          expandable: false,
          onToggle: noop,
          running: true,
        }),
      ])
    }
  },
})

const StartedActionRow = defineComponent({
  name: 'StartedActionRow',
  props: {
    toolName: { type: String, required: true },
    block: { type: Object as PropType<StartedProps['block']>, required: true },
    inspect: { type: Function as PropType<StartedProps['inspect']>, default: undefined },
    loadImage: { type: Function as PropType<MessageImageLoader>, required: true },
    useDisclosure: { type: Function as PropType<StartedProps['useDisclosure']>, required: true },
    useCuaHost: { type: Function as PropType<StartedProps['useCuaHost']>, required: true },
    renderFactorySlot: { type: Function as PropType<StartedProps['renderFactorySlot']>, required: true },
    t: { type: Function as PropType<StartedProps['t']>, required: true },
  },
  setup(props) {
    const disclosure = props.useDisclosure()
    const hostPlatform = props.useCuaHost(host => host.platform)
    const loadable = ref(true)

    const model = computed(() => cuaActionModel(props.block.args))
    const settled = computed(() => 'kind' in props.block)
    const argsRaw = computed(() => (settled.value ? (props.block as SettledBlock).call?.argsRaw : (props.block as { argsRaw?: string }).argsRaw) ?? '')
    const output = computed(() => settled.value ? resultText(props.block as SettledBlock, props.t) : '')

    const status = computed(() => {
      let state: 'running' | 'ok' | 'error' | 'stopped' = 'running'
      const platform = keyPlatform(model.value, hostPlatform.value)
      let summary = detailText(model.value.detail, platform, props.t)
      if (settled.value) {
        const blk = props.block as SettledBlock
        if (blk.error?.code === 'interrupted') {
          state = 'stopped'
          summary = props.t('row.stopped')
        } else if (blk.isError) {
          state = 'error'
          const reason = firstLine(output.value)
          summary = reason === '' ? props.t('row.failed') : props.t('row.failedWith', { reason })
        } else {
          state = 'ok'
        }
      }
      return { state, summary, platform }
    })

    const expandable = computed(() => argsRaw.value !== '' || output.value !== '')
    const open = computed(() => disclosure.value.expanded && expandable.value)
    const screenshots = computed(() =>
      settled.value && status.value.state === 'ok' && model.value.kind === 'screenshot'
        ? resultImages(props.block as SettledBlock)
        : [],
    )

    watch(
      [screenshots, () => props.loadImage, open],
      ([imgs, loader, isOpen], _prev, onCleanup) => {
        if (!isOpen) return
        let current = true
        onCleanup(() => { current = false })
        Promise.all(imgs.map(image => loader(image.attachment))).then(
          () => { if (current) loadable.value = true },
          () => { if (current) loadable.value = false },
        )
      },
      { immediate: true },
    )

    return () => {
      const { kind } = model.value
      const { state, summary, platform } = status.value
      const incomplete = state === 'error' || state === 'stopped'
      const io = h(IoCard, { argsRaw: argsRaw.value, output: output.value, failed: state === 'error', t: props.t })

      return h('div', { class: css.root, 'data-tool': props.toolName, 'data-state': state }, [
        state === 'running' ? h('span', { class: css.visuallyHidden }, props.t('row.running')) : null,
        h(
          DisclosureRow,
          {
            icon: (kind === undefined ? genericIcon : ACTION_ICONS[kind])(),
            title: actionTitle(model.value, platform, props.t),
            running: state === 'running',
            open: open.value,
            expandable: expandable.value,
            expandOnRowClick: true,
            keepContentWhenOpen: true,
            onToggle: disclosure.value.toggle,
          },
          {
            collapsedContent: summary !== ''
              ? () =>
                h(Fragment, null, [
                  h('span', { class: css.separator, 'data-shimmer-decoration': '', 'aria-hidden': 'true' }),
                  h('span', { class: css.summary, 'data-tone': incomplete ? state : undefined }, [
                    h(TextShimmer, null, { default: () => summary }),
                  ]),
                ])
              : undefined,
            default: () =>
              open.value
                ? h('div', { class: css.bodyWrap }, [
                  h('div', { class: css.body }, [
                    screenshots.value.length > 0 && loadable.value
                      ? props.renderFactorySlot(
                        'conversation.images.content',
                        { images: screenshots.value, loadImage: props.loadImage, align: 'start' },
                        { fallback: io },
                      )
                      : io,
                  ]),
                  props.inspect !== undefined
                    ? h('button', { type: 'button', class: css.inspectButton, onClick: props.inspect }, [
                      h(IconInspectOutlineRegular),
                      props.t('row.inspect'),
                    ])
                    : null,
                ])
                : null,
          },
        ),
      ])
    }
  },
})

/**
 * Render one `cua` call as an action label with its arguments and result on expansion.
 */
export const CuaActionRow = defineComponent({
  name: 'CuaActionRow',
  inheritAttrs: false,
  setup(_props, { attrs }) {
    return () => {
      const p = attrs as unknown as CuaActionRowProps
      return p.phase === 'preparing'
        ? h(PreparingActionRow, p as unknown as Record<string, unknown>)
        : h(StartedActionRow, p as unknown as Record<string, unknown>)
    }
  },
})
