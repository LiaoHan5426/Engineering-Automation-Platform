/**
 * The browse picking occupant (package-internal; the `./client` surface
 * exposes only the Loader exports). Same-package tests exercise it directly
 * through this module.
 */
import { defineComponent, h } from 'vue'
import type { DirectoryListing } from '@deepseek-ai/dsh-api-remotes/client'
import type { Translate } from '@deepseek-ai/dsh-client-locale/client'
// Type-only: the owner contract of the directory-flow holes.
import type { DirectoryFlowOwnerProps } from '@deepseek-ai/dsh-client-ui-workspace-vue/client'
import { DirectoryBrowser, type DirectoryBrowserListing } from './DirectoryBrowser.tsx'

/** Injected face: the browse wire calls and copy the dialog drives (bound in apply's closure). */
export interface BrowseFlowInjected {
  /** List one directory level (absent path = the Host home directory); the signal aborts a superseded scan. */
  listDirectory: (path?: string, signal?: AbortSignal) => Promise<DirectoryListing>
  /** Create one child directory under an existing parent. */
  createDirectory: (path: string, name: string) => Promise<string>
  /** Localized dialog copy (this package's namespace). */
  t: Translate
}

/**
 * Flow occupant: adapts the hole's owner conversation onto the browser
 * dialog — a confirmed directory is the picked path, dismissal is the
 * cancellation. Browse failures (unreadable targets, create conflicts) stay
 * inside the dialog's own alert surfaces, so the owner's `onError` arm is
 * never driven by this occupant.
 * @param props - owner conversation plus the injected browse face.
 * @returns the dialog element (renders nothing while closed).
 */
export const BrowseDirectoryFlow = defineComponent(
  (props: DirectoryFlowOwnerProps & BrowseFlowInjected) => () => {
    return h(DirectoryBrowser, {
      open: props.open,
      busy: props.busy,
      listDirectory: props.listDirectory,
      createDirectory: props.createDirectory,
      t: props.t,
      onOpen: props.onPicked,
      onClose: props.onCancel,
    })
  },
  {
    props: [
      'open',
      'busy',
      'onPicked',
      'onCancel',
      'onError',
      'listDirectory',
      'createDirectory',
      't',
    ],
    inheritAttrs: false,
  },
)

export interface DirectoryBrowserDialogProps {
  readonly title?: string | undefined
  readonly open: boolean
  readonly busy: boolean
  readonly listDirectory: (path?: string, signal?: AbortSignal) => Promise<DirectoryBrowserListing>
  readonly createDirectory?: ((path: string, name: string) => Promise<string>) | undefined
  readonly onOpen: (path: string) => void
  readonly onClose: () => void
}

export type DirectoryBrowserDialogDefinitionProps = DirectoryBrowserDialogProps & {
  readonly t: Translate
}

export const DirectoryBrowserDialog = defineComponent(
  (props: DirectoryBrowserDialogDefinitionProps) => () => {
    return h(DirectoryBrowser, {
      open: props.open,
      busy: props.busy,
      title: props.title,
      listDirectory: props.listDirectory,
      createDirectory: props.createDirectory,
      t: props.t,
      onOpen: props.onOpen,
      onClose: props.onClose,
    })
  },
  {
    props: ['open', 'busy', 'title', 'listDirectory', 'createDirectory', 't', 'onOpen', 'onClose'],
    inheritAttrs: false,
  },
)
