/** Root/subcall Tool composition with one keyed atomic dispatch path. */
import { computed, defineComponent, h, shallowRef, type VNode, type VNodeChild } from 'vue'
import clsx from 'clsx'
import type { ToolCallBlock } from '@deepseek-ai/dsh-client-ui-chat-vue/client'
import { DisclosureRow, IconEllipsisOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ToolCallOwnerProps, ToolCallPhaseProps, ToolTreeProps } from '../contract/slots.ts'
import { ProgramCallRow } from './components/ProgramCallRow.tsx'
import { toolFileTarget } from './file-menu.ts'
import { classifyTool, toolRowModel } from './models/tool-call-model.ts'
import { GenericToolCard } from './toolviews/GenericToolCard.tsx'
import css from './ToolCallTree.module.css'

function toolCallPhase(block: ToolCallBlock): ToolCallPhaseProps {
  if ('kind' in block) return { phase: 'result', block }
  return block.phase === 'preparing' ? { phase: 'preparing', block } : { phase: 'start', block }
}

/** Resolve a Tool call's wire name from its current stage. */
function callName(call: ToolCallPhaseProps): string {
  return call.phase === 'result' ? (call.block.call?.name ?? '') : call.block.name
}

const SUB_CALL_LIST_LIMIT = 24
const SUB_CALL_LIST_INITIAL = 20
const OMISSION_ICON = h(IconEllipsisOutlineRegular, { size: 14 })
function noToggle(): void {}

type SubCallListProps = Pick<
  ToolTreeProps,
  'renderSlot' | 'cwd' | 'openFile' | 'inspectCall' | 'loadImage' | 'useDisclosure' | 't'
> & {
  renderFallback: (owner: ToolCallOwnerProps) => VNodeChild
  subCalls: readonly ToolCallBlock[]
  home?: string | undefined
  programCallsOpen: boolean
}

const SubCallList = defineComponent((props: SubCallListProps) => {
  const limit = shallowRef(SUB_CALL_LIST_INITIAL)
  const reveal = () => {
    limit.value *= 2
  }
  const revealFromKeyboard = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    reveal()
  }
  return () => {
    const listed = props.subCalls.length > SUB_CALL_LIST_LIMIT ? props.subCalls.slice(0, limit.value) : props.subCalls
    const omitted = props.subCalls.length - listed.length
    return h('div', { class: css.rows, 'data-subcalls': '' }, [
      ...listed.map(child =>
        h(ToolCallBranch, {
          renderSlot: props.renderSlot,
          cwd: props.cwd,
          home: props.home,
          openFile: props.openFile,
          renderFallback: props.renderFallback,
          inspectCall: props.inspectCall,
          useDisclosure: props.useDisclosure,
          loadImage: props.loadImage,
          t: props.t,
          programCallsOpen: props.programCallsOpen,
          block: child,
          key: child.callId,
        }),
      ),
      omitted > 0
        ? h(
            'div',
            {
              class: css.omission,
              'data-subcalls-omitted': omitted,
              role: 'button',
              tabindex: 0,
              onClick: reveal,
              onKeydown: revealFromKeyboard,
            },
            [
              h(DisclosureRow, {
                icon: OMISSION_ICON,
                title: props.t('row.subCallsOmitted', { count: omitted }),
                open: false,
                expandable: false,
                onToggle: noToggle,
              }),
            ],
          )
        : null,
    ])
  }
}, {
  name: 'SubCallList',
  props: ['renderSlot', 'subCalls', 'cwd', 'home', 'openFile', 'renderFallback', 'inspectCall', 'useDisclosure', 'loadImage', 't', 'programCallsOpen'],
  inheritAttrs: false,
})

const ProgramCallBranch = defineComponent((props: Pick<ToolTreeProps, 'useDisclosure' | 't'> & {
  toolName: string
  block: ToolCallBlock
  programCallsOpen: boolean
}, { slots }) => {
  const disclosure = props.useDisclosure()
  return () => {
    const expanded = props.programCallsOpen || disclosure.value.expanded
    return h(
      ProgramCallRow,
      {
        toolName: props.toolName,
        block: props.block,
        expanded,
        collapsible: !props.programCallsOpen,
        onToggle: disclosure.value.toggle,
        t: props.t,
      },
      { default: () => slots.default?.() },
    )
  }
}, {
  name: 'ProgramCallBranch',
  props: ['toolName', 'block', 'useDisclosure', 't', 'programCallsOpen'],
  inheritAttrs: false,
})

type BranchProps = Pick<
  ToolTreeProps,
  'renderSlot' | 'cwd' | 'openFile' | 'inspectCall' | 'loadImage' | 'useDisclosure' | 't'
> & {
  renderFallback: (owner: ToolCallOwnerProps) => VNodeChild
  block: ToolCallBlock
  home?: string | undefined
  programCallsOpen: boolean
}

/** A stable block owns one atomic dispatch and its recursive children. */
const ToolCallBranch = defineComponent(
  (props: BranchProps) => {
    const call = computed(() => toolCallPhase(props.block))
    const owner = computed<ToolCallOwnerProps>(() => {
      const callId = call.value.block.callId
      return {
        callId,
        toolName: callName(call.value),
        ...call.value,
        openFile: props.openFile,
        cwd: props.cwd,
        home: props.home,
        loadImage: props.loadImage,
        useDisclosure: props.useDisclosure,
        inspect:
          props.inspectCall === undefined
            ? undefined
            : () => {
              props.inspectCall?.(callId)
            },
      }
    })
    const denied = computed(
      () =>
        call.value.phase === 'result' &&
        toolRowModel(owner.value.toolName, call.value.block).autoReviewDenial !== null,
    )
    return (): VNode => {
      const view = denied.value
        ? props.renderFallback(owner.value)
        : props.renderSlot('tool.call.toolview', owner.value, {
            entryKey: owner.value.toolName,
            fallback: props.renderFallback(owner.value),
          })
      const subCallRows =
        call.value.phase !== 'preparing' && call.value.block.subCalls.length > 0
          ? h(SubCallList, {
              renderSlot: props.renderSlot,
              subCalls: call.value.block.subCalls,
              cwd: props.cwd,
              home: props.home,
              openFile: props.openFile,
              renderFallback: props.renderFallback,
              inspectCall: props.inspectCall,
              useDisclosure: props.useDisclosure,
              loadImage: props.loadImage,
              t: props.t,
              programCallsOpen: props.programCallsOpen,
            })
          : null
      return h(
        'div',
        {
          class: css.callRow,
          'data-chat-anchor-key': `call:${owner.value.callId}`,
          'data-chat-call-id': owner.value.callId,
        },
        classifyTool(owner.value.toolName) === 'code'
          ? [
              h(
                ProgramCallBranch,
                {
                  toolName: owner.value.toolName,
                  block: props.block,
                  useDisclosure: props.useDisclosure,
                  t: props.t,
                  programCallsOpen: props.programCallsOpen,
                },
                {
                  default: () => h('div', { class: clsx(css.nested, css.rows) }, [view, subCallRows]),
                },
              ),
            ]
          : [
              view,
              subCallRows !== null ? h('div', { class: css.nested }, [subCallRows]) : null,
            ],
      )
    }
  },
  {
    name: 'ToolCallBranch',
    props: [
      'cwd',
      'openFile',
      'inspectCall',
      'loadImage',
      'renderSlot',
      'useDisclosure',
      'renderFallback',
      'block',
      'home',
      't',
      'programCallsOpen',
    ],
    inheritAttrs: false,
  },
)

/** Render one root Tool call and its recursive children through the same atomic keyed dispatch. */
export const ToolCallTree = defineComponent(
  (props: ToolTreeProps) => {
    const { getTriggerProps } = props.useContextMenu()
    const getFileTriggerProps = (path: string) =>
      getTriggerProps(() => toolFileTarget(props.sessionId, path, props.resolveFilePath, props.resolveFileHost))
    const renderFallback = (owner: ToolCallOwnerProps) =>
      h(GenericToolCard, {
        ...owner,
        t: props.t,
        getFileTriggerProps,
      })
    const home = props.useHostInfo(info => info.home)
    const programCallsOpen = typeof props.usePresentation === 'function'
      ? props.usePresentation(policy => policy.programCallsOpen)
      : computed(() => true)
    return () =>
      h(ToolCallBranch, {
        renderSlot: props.renderSlot,
        block: props.node.data.root,
        cwd: props.cwd,
        home: home.value,
        openFile: props.openFile,
        renderFallback,
        inspectCall: props.inspectCall,
        useDisclosure: props.useDisclosure,
        loadImage: props.loadImage,
        t: props.t,
        programCallsOpen: programCallsOpen.value,
      })
  },
  {
    name: 'ToolCallTree',
    props: [
      'groupPart',
      'cwd',
      'openFile',
      'inspectCall',
      'forkAt',
      'loadImage',
      'turnProcess',
      'node',
      'useTurnData',
      'useDisclosure',
      'useGroupAction',
      'useSession',
      'sessionId',
      'useProjection',
      'useAccess',
      'useConversation',
      'useInput',
      'inputActions',
      'useChat',
      'useRemoteAccess',
      'useSessions',
      'useSessionRetainInfo',
      'useSessionAccess',
      'useContextMenu',
      'useWorkspaces',
      'renderSlot',
      '__renders',
      'SessionProvider',
      't',
      'resolveFilePath',
      'resolveFileHost',
      'usePresentation',
      'useHostInfo',
    ],
    inheritAttrs: false,
  },
)
