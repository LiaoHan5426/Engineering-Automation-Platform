export { default as IframeHost } from "./IframeHost.vue";
export {
  createPortalAuth,
  installAuthGuard,
  isAuthenticated,
  isPublicPortalPath,
  PORTAL_USER_STORAGE_KEY,
  resolveSafeRedirect,
  type AuthGuardOptions,
} from "./auth-guard.ts";
export {
  installRemoteModuleGuard,
  remoteLoadError,
  remoteLoading,
  type MfRuntimeAdapter,
  type RemoteModuleController,
} from "./remote-loader.ts";
