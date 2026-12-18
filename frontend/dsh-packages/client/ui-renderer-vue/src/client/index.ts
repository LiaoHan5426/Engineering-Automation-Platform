/**
 * Browser UI renderer. It installs the slot renderer after its Cordis
 * dependencies activate and exposes the mount operation used by the web boot
 * kernel after the complete client roster settles.
 */
import type { DefineComponent, Ref } from 'vue'
import type { Context } from '@deepseek-ai/cordis'
import type { DocumentPortalProps } from './document-portal.ts'
import type { DocumentViewport } from './document-viewport.ts'
import { createVueSlotRenderer } from './vue/slots.ts'
import { SlotRegistry } from './registry.ts'
import { UiRenderer } from './renderer.ts'

export { SlotRegistry } from './registry.ts'
export type { RootOwnerProps } from './registry.ts'
export type { DocumentPortalProps } from './document-portal.ts'
export type { DocumentViewport } from './document-viewport.ts'

export type {
  ChainRenderOpts,
  HostObservable,
  RenderOpts,
  SnapshotSelectorHook,
  SlotRenderer,
  ScopedStandardSourceBinding,
  SlotRendererHost,
  SlotScopeAdapter,
  StandardSourceBinding,
  StoreInstanceLike,
} from '@deepseek-ai/dsh-client-ui-slots/client'

/** Mount operation exposed to the framework-free boot kernel. */
export interface UiRendererService {
  /**
   * Mount the assembled application into the supplied element.
   * @param container - Application mount point.
   * @returns Disposer that unmounts the native Vue application.
   */
  mount: (container: HTMLElement) => () => void
}

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface GlobalStandardProps {
    /** @returns A stable portal component for this application mount. Its native keydown handlers listen on the document. */
    useDocumentPortal: () => DefineComponent<DocumentPortalProps>
    /** @returns A Vue readonly ref over the mount document's layout viewport in CSS pixels. */
    useDocumentViewport: () => Readonly<Ref<DocumentViewport>>
  }
}

declare module '@deepseek-ai/cordis' {
  interface Events {
    /**
     * An ordinary Slot declaration or entry registration set changed. Factory
     * definitions publish through `subscribeFactory()` instead.
     * @mode emit
     * @param key - mutated SlotMap key.
     */
    'slots/changed'(key: string): void
  }
  interface Context {
    /** Renderer-owned UI composition registry. */
    slots: SlotRegistry
    /** Mount face provided after the UI renderer activates. */
    uiRenderer: UiRendererService
  }
}

/** Services required before application assembly. */
export const inject: string[] = ['modules']

/**
 * Install the slot renderer and provide the application mount face.
 * @param ctx - Plugin context.
 */
export function apply(ctx: Context): void {
  const slots = new SlotRegistry(ctx)
  slots.install(createVueSlotRenderer())
  const renderer = new UiRenderer(ctx)
  ctx.effect(function* () {
    yield ctx.effect(
      () => () => {
        renderer.dispose()
      },
      'ui-renderer: application lifetime',
    )
    yield ctx.reflect.provide('uiRenderer', renderer)
  }, 'ui-renderer: service lifetime')
}

/** Bind an external snapshot selector once in a native Vue setup scope. */
export { useObservableSelector } from '@deepseek-ai/dsh-client-ui-primitives/client'
