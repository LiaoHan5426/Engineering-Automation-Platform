/**
 * Data management row of General settings that imports DeepSeek chats into a chosen Workspace.
 */
import { computed, defineComponent, Fragment, h, onBeforeUnmount, shallowRef, useId, watch } from 'vue'
import clsx from 'clsx'
import {
  Button, fileSizeText, FileTypeIcon, IconCheckCircleFillRegular, IconChevronDownOutlineRegular, IconFolderCloseRegular,
  IconUploadOutlineMedium, IconUserOutlineRegular, IconWarningOutlineRegular, Modal, SegmentedTabs,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRenderFactories, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace-vue/client'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import { workspaceDisplayTitle } from '@deepseek-ai/dsh-api-workspace-controller/default-workspace'
import type { WorkspaceId } from '@deepseek-ai/dsh-workspace/types'
import type { DeepseekChatImportFailureReason, DeepseekChatImportResult } from '../types.ts'
import type { ImportProgress } from './upload.ts'
import css from './ImportSessions.module.css'

export type DeepseekChatImportOutcome =
  | {
    readonly ok: true
    readonly result: DeepseekChatImportResult
    readonly reusedExportAt?: number
  }
  | {
    readonly ok: false
    readonly reason: DeepseekChatImportFailureReason | 'upload-failed' | 'request-failed' | 'unknown'
    readonly message: string
    readonly limit?: number
  }

export interface DeepseekChatImportAccountSource {
  readonly offered: boolean
  readonly signedIn: boolean
  readonly canSignIn: boolean
  readonly revision: number
}

export interface DeepseekChatImportAccount {
  readonly name: string | null
  readonly contact: string | null
  readonly avatarUrl: string | null
}

export interface DeepseekChatImportInjected {
  readonly hooks: { accountSource: HostObservable<DeepseekChatImportAccountSource> }
  readonly readHostLimits: () => Promise<number | null>
  readonly loadAccount: () => Promise<DeepseekChatImportAccount | null>
  readonly reportError: (text: string) => void
  readonly signIn: () => void
  readonly formatTime: (time: number) => string
  readonly importAccount: (
    workspaceId: WorkspaceId, onProgress: (progress: ImportProgress) => void, signal: AbortSignal,
  ) => Promise<DeepseekChatImportOutcome>
  readonly importArchive: (
    file: File, workspaceId: WorkspaceId, onProgress: (progress: ImportProgress) => void, signal: AbortSignal,
  ) => Promise<DeepseekChatImportOutcome>
}

export type ImportSessionsRowProps =
  PropsRuntime<'settings.general.group.data.item'>
  & PropsRenderFactories
  & InjectFace<DeepseekChatImportInjected>
  & PropsLocale<'deepseekChatImport'>

type Translate = ImportSessionsRowProps['t']
type ImportSource = 'account' | 'file'
type ImportOrigin =
  | { readonly source: 'file'; readonly file: File }
  | { readonly source: 'account'; readonly name: string; readonly contact: string | null; readonly avatarUrl: string | null }
type DialogState =
  | { readonly phase: 'editing' }
  | { readonly phase: 'running'; readonly origin: ImportOrigin; readonly progress: ImportProgress }
  | { readonly phase: 'done'; readonly result: DeepseekChatImportResult; readonly workspace: string; readonly reusedExportAt: number | undefined }

const ZIP_TYPES: ReadonlySet<string> = new Set(['application/zip', 'application/x-zip-compressed'])

function isZip(file: File): boolean {
  return ZIP_TYPES.has(file.type) || file.name.toLowerCase().endsWith('.zip')
}

export const ImportSessionsRow = defineComponent((props: ImportSessionsRowProps) => {
  const allowed = props.useRemoteAccess('deepseekChatImport/limits')
  const dialog = shallowRef<{ readonly maxSessions: number | null } | null>(null)
  const closeDialog = (): void => { dialog.value = null }
  const openDialog = (): void => {
    void props.readHostLimits().then((maxSessions) => { dialog.value = { maxSessions } })
  }
  return () => {
    if (!allowed.value) return null
    return h('div', { class: css.row }, [
      h('div', { class: css.rowText }, [
        h('div', { class: css.rowTitle }, props.t('settings.title')),
        h('div', { class: css.rowDescription }, props.t('settings.description')),
      ]),
      h('button', { type: 'button', class: css.rowAction, onClick: openDialog }, props.t('settings.action')),
      dialog.value !== null
        ? h(ImportDialog, { ...props, maxSessions: dialog.value.maxSessions, onClose: closeDialog })
        : null,
    ])
  }
}, {
  props: [
    'useRemoteAccess', 'readHostLimits', 'loadAccount', 'reportError', 'signIn', 'formatTime',
    'importAccount', 'importArchive', 'useAccountSource', 'renderFactorySlot', 'useSessions', 'useWorkspaces', 't',
  ],
  inheritAttrs: false,
})

const ImportDialog = defineComponent((props: ImportSessionsRowProps & { maxSessions: number | null; onClose: () => void }) => {
  const account = props.useAccountSource(state => state)
  const workspaces = props.useWorkspaces(state => state.items)
  const currentSessionId = props.useSessions(state =>
    Object.values(state.byId).find(session => (session.retainedBy.mainView ?? 0) > 0)?.id,
  )
  const file = shallowRef<File | null>(null)
  const dragging = shallowRef(false)
  const workspaceId = shallowRef<WorkspaceId | undefined>(
    workspaces.value.find(workspace => currentSessionId.value !== undefined && workspace.sessionIds.includes(currentSessionId.value))?.workspaceId,
  )
  const pickerOpen = shallowRef(false)
  const state = shallowRef<DialogState>({ phase: 'editing' })
  const chosenSource = shallowRef<ImportSource>('account')
  const source = computed<ImportSource>(() => account.value.offered ? chosenSource.value : 'file')
  const profile = shallowRef<DeepseekChatImportAccount | null>(null)
  const profileLoading = shallowRef(false)

  watch(
    () => [account.value.offered && account.value.signedIn, account.value.revision, props.loadAccount] as const,
    ([signedIn, _rev, loadAccount], _prev, onCleanup) => {
      if (!signedIn) return
      let current = true
      profileLoading.value = true
      void loadAccount().then((loaded) => {
        if (!current) return
        profile.value = loaded
        profileLoading.value = false
      })
      onCleanup(() => {
        current = false
        profile.value = null
        profileLoading.value = false
      })
    },
    { immediate: true },
  )

  const fileInput = shallowRef<HTMLInputElement | null>(null)
  const workspaceButton = shallowRef<HTMLButtonElement | null>(null)
  let request: AbortController | null = null
  const ids = useId()
  onBeforeUnmount(() => { request?.abort() })

  const titleOf = (item: (typeof workspaces.value)[number]) =>
    workspaceDisplayTitle(item.title, props.t('workspace.defaultName'))

  const close = (): void => {
    request?.abort()
    props.onClose()
  }
  const chooseSource = (value: ImportSource): void => {
    chosenSource.value = value
    state.value = { phase: 'editing' }
  }
  const pickFile = (): void => { fileInput.value?.click() }
  const choose = (chosen: File) => {
    if (isZip(chosen)) {
      file.value = chosen
      state.value = { phase: 'editing' }
    } else {
      props.reportError(props.t('error.unreadable-archive'))
    }
  }
  const claimFileDrag = (event: DragEvent): boolean => {
    if (!event.dataTransfer?.types.includes('Files')) return false
    event.stopPropagation()
    return true
  }
  const acceptDrag = (event: DragEvent): void => {
    if (!claimFileDrag(event)) return
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    dragging.value = true
  }
  const dropHandlers = {
    onDragenter: acceptDrag,
    onDragover: acceptDrag,
    onDragleave: (event: DragEvent) => {
      claimFileDrag(event)
      if (event.relatedTarget instanceof Node && (event.currentTarget as HTMLElement).contains(event.relatedTarget)) return
      dragging.value = false
    },
    onDrop: (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes('Files')) return
      event.preventDefault()
      event.stopPropagation()
      dragging.value = false
      const dropped = event.dataTransfer.files[0]
      if (dropped !== undefined) choose(dropped)
    },
  }

  const submit = (origin: ImportOrigin, target: (typeof workspaces.value)[number]) => {
    const controller = new AbortController()
    request = controller
    const report = (progress: ImportProgress) => {
      if (!controller.signal.aborted) state.value = { phase: 'running', origin, progress }
    }
    state.value = {
      phase: 'running',
      origin,
      progress: origin.source === 'file' ? { phase: 'uploading', fraction: 0 } : { phase: 'requesting' },
    }
    const importing = origin.source === 'file'
      ? props.importArchive(origin.file, target.workspaceId, report, controller.signal)
      : props.importAccount(target.workspaceId, report, controller.signal)
    void importing.then((outcome) => {
      if (controller.signal.aborted) return
      if (outcome.ok) {
        state.value = { phase: 'done', result: outcome.result, workspace: titleOf(target), reusedExportAt: outcome.reusedExportAt }
      } else {
        state.value = { phase: 'editing' }
        props.reportError(failureText(outcome, props.t))
      }
    }, (error: unknown) => {
      if (controller.signal.aborted) return
      const message = error instanceof Error ? error.message : String(error)
      state.value = { phase: 'editing' }
      props.reportError(props.t('error.unknown', { message }))
    })
  }

  return () => {
    const t = props.t
    const current = state.value
    const workspace = workspaces.value.find(item => item.workspaceId === workspaceId.value)
    const frame = { open: true, onClose: close, closeLabel: t('dialog.close'), title: t('dialog.title'), class: clsx(css.dialog) }

    if (current.phase === 'done') {
      const { result } = current
      return h(Modal, frame, {
        footer: () => h(Button, { variant: 'primary', onClick: close }, { default: () => t('dialog.done') }),
        default: () => h('div', { class: css.done }, [
          h(IconCheckCircleFillRegular, { size: 18, class: css.doneIcon }),
          h('div', { class: css.summary, role: 'status' }, [
            h('p', null, t(plural('result.imported', result.sessionIds.length), { count: String(result.sessionIds.length), name: current.workspace })),
            result.skipped.length > 0
              ? h('p', { class: css.summaryFailed }, t(plural('result.skipped', result.skipped.length), { count: String(result.skipped.length) }))
              : null,
            current.reusedExportAt !== undefined
              ? h('p', { class: css.summaryNote }, t('result.reusedExport', { time: props.formatTime(current.reusedExportAt) }))
              : null,
            result.omittedByLimit > 0
              ? h('p', { class: css.summaryNote }, t(plural('result.omitted', result.omittedByLimit), { count: String(result.omittedByLimit) }))
              : null,
          ]),
        ]),
      })
    }

    if (current.phase === 'running') {
      const progressText = runningText(current.progress, t)
      return h(Modal, frame, {
        footer: () => h(Button, { variant: 'outline', onClick: close }, { default: () => t('dialog.cancel') }),
        default: () => h('div', { class: css.form }, [
          current.origin.source === 'file'
            ? h(ChosenFile, { file: current.origin.file })
            : h(AccountCard, { name: current.origin.name, contact: current.origin.contact, avatarUrl: current.origin.avatarUrl }),
          h('div', { class: css.progressBlock }, [
            h('div', { class: css.progressText, role: 'status' }, progressText),
            h(ProgressBar, { progress: current.progress, label: progressText }),
            current.progress.phase === 'waiting' ? h('p', { class: css.progressHint }, t('dialog.waitingExportHint')) : null,
          ]),
        ]),
      })
    }

    const accountName = profile.value?.name ?? t('dialog.accountFallback')
    const accountContact = profile.value?.contact ?? null
    const accountAvatarUrl = profile.value?.avatarUrl ?? null
    const origin = importOrigin(source.value, account.value.signedIn, { name: accountName, contact: accountContact, avatarUrl: accountAvatarUrl }, file.value)
    const startImport = (): void => {
      if (origin === null || workspace === undefined) return
      submit(origin, workspace)
    }
    const dropTitle = t('dialog.drop')
    const tabId = (value: ImportSource) => `${ids}-source-${value}`
    const panelAttrs = account.value.offered ? { role: 'tabpanel', id: `${ids}-source`, 'aria-labelledby': tabId(source.value) } : {}

    return h(Modal, frame, {
      footer: () => h(Fragment, null, [
        h(Button, { variant: 'outline', onClick: close }, { default: () => t('dialog.cancel') }),
        h(Button, {
          variant: 'primary',
          disabled: origin === null || workspace === undefined,
          onClick: origin !== null && workspace !== undefined ? startImport : undefined,
        }, { default: () => t('dialog.import') }),
      ]),
      default: () => h('div', { class: css.form }, [
        account.value.offered
          ? h(SegmentedTabs, {
              size: 'sm',
              label: t('dialog.source'),
              value: source.value,
              onChange: chooseSource,
              items: [
                { value: 'account', label: t('dialog.sourceAccount'), id: tabId('account'), panelId: `${ids}-source` },
                { value: 'file', label: t('dialog.sourceFile'), id: tabId('file'), panelId: `${ids}-source` },
              ],
            })
          : null,
        h('div', { class: css.sourceBlock, ...panelAttrs }, [
          source.value === 'account'
            ? (account.value.signedIn
                ? h(AccountCard, { name: accountName, contact: accountContact, avatarUrl: accountAvatarUrl, loading: profileLoading.value })
                : h('div', { class: clsx(css.source, css.stack, css.signedOut) }, [
                    account.value.canSignIn
                      ? h(Button, { class: css.signIn, variant: 'outline', size: 'sm', onClick: props.signIn }, { default: () => t('dialog.signIn') })
                      : null,
                    h('span', { class: css.stackHint }, t('dialog.accountSignedOut')),
                  ]))
            : null,
          source.value === 'file'
            ? (file.value === null
                ? h('button', {
                    type: 'button',
                    class: clsx(css.source, css.stack, css.drop, dragging.value && css.dragging),
                    'aria-describedby': `${ids}-hint`,
                    'data-zip-drop': '',
                    'data-modal-autofocus': '',
                    onClick: pickFile,
                    ...dropHandlers,
                  }, [h(ZipDropHint, { title: dropTitle, hint: t('dialog.dropHint'), hintId: `${ids}-hint` })])
                : h('div', {
                    'data-zip-drop': '',
                    class: clsx(css.source, css.stack, css.replaceable, css.selectedFile, dragging.value && css.dragging),
                    ...dropHandlers,
                  }, [
                    h('div', { class: clsx(css.fileSelection, dragging.value && css.concealed) }, [
                      h(ChosenFileContent, { file: file.value }),
                      h(Button, { class: css.changeFile, variant: 'outline', size: 'sm', onClick: pickFile }, { default: () => t('dialog.changeFile') }),
                    ]),
                    dragging.value
                      ? h('div', { class: css.replacementHint }, [h(ZipDropHint, { title: dropTitle, hint: t('dialog.dropHint') })])
                      : null,
                  ]))
            : null,
          source.value === 'file'
            ? h('input', {
                ref: fileInput,
                class: css.hiddenInput,
                type: 'file',
                accept: '.zip,application/zip',
                'aria-label': t('dialog.file'),
                tabindex: -1,
                onChange: (event: Event) => {
                  const input = event.target as HTMLInputElement
                  const chosen = input.files?.[0]
                  if (chosen !== undefined) choose(chosen)
                  input.value = ''
                },
              })
            : null,
        ]),
        h('div', { class: css.field }, [
          h('span', { class: css.label, id: `${ids}-workspace` }, t('dialog.workspace')),
          h('button', {
            ref: workspaceButton,
            type: 'button',
            class: css.workspaceButton,
            'aria-haspopup': 'menu',
            'aria-expanded': pickerOpen.value,
            'aria-labelledby': `${ids}-workspace ${ids}-workspace-value`,
            title: workspace?.path,
            onClick: () => { pickerOpen.value = !pickerOpen.value },
          }, [
            h(IconFolderCloseRegular, { size: 16 }),
            h('span', { class: css.workspaceTitle, id: `${ids}-workspace-value` }, workspace === undefined ? t('dialog.chooseWorkspace') : titleOf(workspace)),
            h(IconChevronDownOutlineRegular, { size: 14, class: css.workspaceChevron }),
          ]),
          props.renderFactorySlot('workspace.picker', {
            open: pickerOpen.value,
            anchorRef: { get current() { return workspaceButton.value } },
            selectedId: workspaceId.value,
            onPick: (id: WorkspaceId) => {
              workspaceId.value = id
              pickerOpen.value = false
              state.value = { phase: 'editing' }
            },
            onClose: () => { pickerOpen.value = false },
          }),
        ]),
        h('p', { class: css.note }, [
          h(IconWarningOutlineRegular, { size: 12, class: css.noteIcon }),
          h('span', { class: css.noteLines }, [
            h('span', null, t('dialog.oneTimeNote')),
            props.maxSessions !== null ? h('span', null, t('dialog.limitNote', { count: String(props.maxSessions) })) : null,
          ]),
        ]),
      ]),
    })
  }
}, {
  props: [
    'useRemoteAccess', 'readHostLimits', 'loadAccount', 'reportError', 'signIn', 'formatTime',
    'importAccount', 'importArchive', 'useAccountSource', 'renderFactorySlot', 'useSessions', 'useWorkspaces',
    't', 'maxSessions', 'onClose',
  ],
  inheritAttrs: false,
})

const ZipDropHint = defineComponent((props: { title: string; hint: string; hintId?: string }) => () => h(Fragment, null, [
  h(IconUploadOutlineMedium, { size: 16, class: css.stackIcon }),
  h('span', { class: css.stackTitle }, props.title),
  h('span', { class: css.stackHint, id: props.hintId }, props.hint),
]), { props: ['title', 'hint', 'hintId'], inheritAttrs: false })

const ChosenFileContent = defineComponent((props: { file: File }) => () => h(Fragment, null, [
  h(FileTypeIcon, { path: props.file.name, size: 28, class: css.fileIcon }),
  h('div', { class: css.fileText }, [
    h('span', { class: css.fileName, title: props.file.name }, props.file.name),
    h('span', { class: css.fileSize }, fileSizeText(props.file.size)),
  ]),
]), { props: ['file'], inheritAttrs: false })

const ChosenFile = defineComponent((props: { file: File }) => () => h('div', { class: clsx(css.source, css.stack, css.selectedFile) }, [
  h('div', { class: css.fileSelection }, [h(ChosenFileContent, { file: props.file })]),
]), { props: ['file'], inheritAttrs: false })

const AccountCard = defineComponent((props: { name: string; contact: string | null; avatarUrl: string | null; loading?: boolean }) => () => {
  const loading = props.loading ?? false
  return h('div', { class: clsx(css.source, css.stack), 'aria-busy': loading || undefined }, [
    h(AccountPortrait, { avatarUrl: props.avatarUrl, loading }),
    loading
      ? h(Fragment, null, [
          h('span', { class: clsx(css.skeletonBar, css.skeletonName), 'aria-hidden': 'true' }),
          h('span', { class: clsx(css.skeletonBar, css.skeletonContact), 'aria-hidden': 'true' }),
        ])
      : h(Fragment, null, [
          h('span', { class: css.fileName, title: props.name }, props.name),
          h('span', { class: css.fileSize }, props.contact ?? '\u00a0'),
        ]),
  ])
}, { props: ['name', 'contact', 'avatarUrl', 'loading'], inheritAttrs: false })

const AccountPortrait = defineComponent((props: { avatarUrl: string | null; loading: boolean }) => {
  const failedUrl = shallowRef<string | null>(null)
  return () => {
    if (props.loading) return h('span', { class: css.portrait, 'aria-hidden': 'true' })
    return h('span', { class: css.portrait }, [
      props.avatarUrl !== null && props.avatarUrl !== failedUrl.value
        ? h('img', { class: css.portraitImage, src: props.avatarUrl, alt: '', referrerpolicy: 'no-referrer', onError: () => { failedUrl.value = props.avatarUrl } })
        : h(IconUserOutlineRegular, { size: 16 }),
    ])
  }
}, { props: ['avatarUrl', 'loading'], inheritAttrs: false })

function importOrigin(
  source: ImportSource, signedIn: boolean, card: { name: string; contact: string | null; avatarUrl: string | null }, file: File | null,
): ImportOrigin | null {
  if (source === 'account') {
    if (!signedIn) return null
    return { source: 'account', ...card }
  }
  if (file === null) return null
  return { source: 'file', file }
}

function plural<K extends 'result.imported' | 'result.omitted' | 'result.skipped'>(key: K, count: number): `${K}.one` | `${K}.other` {
  return count === 1 ? `${key}.one` : `${key}.other`
}

function runningText(progress: ImportProgress, t: Translate): string {
  switch (progress.phase) {
    case 'uploading': return t('dialog.uploading', { percent: String(Math.floor(progress.fraction * 100)) })
    case 'reading': return t('dialog.importing')
    case 'requesting': return t('dialog.requestingExport')
    case 'waiting': return t('dialog.waitingExport')
    case 'downloading': return progress.total === null || progress.total === 0
      ? t('dialog.downloadingSize', { size: fileSizeText(progress.received) })
      : t('dialog.downloading', { percent: String(Math.floor((progress.received / progress.total) * 100)) })
    case 'importing': return t('dialog.importingCount', { done: String(progress.done), total: String(progress.total) })
  }
}

function progressValue(progress: ImportProgress): { value: number; max: number } | undefined {
  switch (progress.phase) {
    case 'uploading': return { value: progress.fraction, max: 1 }
    case 'downloading': return progress.total === null || progress.total === 0 ? undefined : { value: progress.received, max: progress.total }
    case 'importing': return progress.done === 0 ? undefined : { value: progress.done, max: progress.total }
    case 'reading':
    case 'requesting':
    case 'waiting': return undefined
  }
}

const ProgressBar = defineComponent((props: { progress: ImportProgress; label: string }) => () => {
  const measured = progressValue(props.progress)
  if (measured === undefined) {
    return h('div', { class: css.progress, role: 'progressbar', 'aria-label': props.label }, [
      h('span', { class: css.progressRun }),
      h('span', { class: clsx(css.progressRun, css.progressRunLate) }),
    ])
  }
  return h('div', {
    class: css.progress,
    role: 'progressbar',
    'aria-label': props.label,
    'aria-valuemin': 0,
    'aria-valuemax': measured.max,
    'aria-valuenow': measured.value,
  }, [
    h('span', { class: css.progressFill, style: { inlineSize: `${(measured.value / measured.max) * 100}%` } }),
  ])
}, { props: ['progress', 'label'], inheritAttrs: false })

function failureText(outcome: Extract<DeepseekChatImportOutcome, { ok: false }>, t: Translate): string {
  switch (outcome.reason) {
    case 'too-large': return outcome.limit === undefined ? outcome.message : t('error.too-large', { limit: fileSizeText(outcome.limit) })
    case 'unreadable-archive': return t('error.unreadable-archive')
    case 'missing-manifest': return t('error.missing-manifest')
    case 'missing-index': return t('error.missing-index')
    case 'unsupported-version': return t('error.unsupported-version')
    case 'no-conversations': return t('error.no-conversations')
    case 'workspace-not-found': return t('error.workspace-not-found')
    case 'busy': return t('error.busy')
    case 'signed-out': return t('error.signed-out')
    case 'no-chat-account': return t('error.no-chat-account')
    case 'account-request-failed': return t('error.account-request-failed')
    case 'export-failed': return t('error.export-failed')
    case 'export-timeout': return t('error.export-timeout')
    case 'download-failed': return t('error.download-failed')
    case 'staging-failed': return t('error.staging-failed')
    case 'upload-failed': return t('error.upload-failed', { message: outcome.message })
    case 'request-failed': return t('error.request-failed', { message: outcome.message })
    case 'unknown': return t('error.unknown', { message: outcome.message })
  }
}
