import { createPortalAuth } from "@eap/portal-runtime";

export const portalAuth = createPortalAuth({
  dev: import.meta.env.DEV,
  mode: import.meta.env.MODE,
  enableMsw: import.meta.env.VITE_ENABLE_MSW === "true",
});
