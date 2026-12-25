import "@eap/theme/index.css";
import { createApp, h } from "vue";
import { configureApiClient, getApiClient } from "@eap/api-client";
import { FallbackPage, type FallbackStatus } from "@eap/layout";
import { createHttpFetch } from "@eap/transport";
import {
  installAuthGuard,
  installRemoteModuleGuard,
  PORTAL_USER_STORAGE_KEY,
} from "@eap/portal-runtime";
import { createPersistedPinia } from "@eap/stores";
import { createRouter, createWebHistory } from "vue-router";
import { init } from "@module-federation/runtime";
import App from "./App.vue";
import { createPortalRegistry } from "./registry.ts";

init({
  name: "eap_portal",
  remotes: [],
});

function makeFallbackRoute(path: string, name: string, status: FallbackStatus) {
  return {
    path,
    name,
    component: {
      setup() {
        return () =>
          h(FallbackPage, {
            status,
            secondaryLabel: "返回上一页",
            onAction: () => {
              if (status === "500" || status === "offline") {
                window.location.reload();
                return;
              }
              void router.push("/");
            },
            onSecondary: () => {
              router.back();
            },
          });
      },
    },
  };
}

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: "/",
      name: "portal-home",
      component: {
        template: '<div id="portal-home" style="padding:16px">Portal Home Ready</div>',
      },
    },
    {
      path: "/app/:appId/:pathMatch(.*)*",
      name: "portal-app-loading",
      component: {
        template: '<div id="portal-app-loading" aria-hidden="true" />',
      },
    },
    makeFallbackRoute("/403", "portal-403", "403"),
    makeFallbackRoute("/404", "portal-404", "404"),
    makeFallbackRoute("/500", "portal-500", "500"),
    makeFallbackRoute("/offline", "portal-offline", "offline"),
    makeFallbackRoute("/:pathMatch(.*)*", "portal-not-found", "404"),
  ],
});

const registry = createPortalRegistry();
installAuthGuard(router);
const moduleController = installRemoteModuleGuard(router, registry);

interface ModuleUpdateDetail {
  id: string;
  entry: string;
  version?: string;
}

window.addEventListener("eap:module-updated", (event) => {
  const detail = (event as CustomEvent<ModuleUpdateDetail>).detail;
  if (!detail?.id || !detail.entry) return;
  registry.updateRemoteEntry?.(detail.id, {
    entry: detail.entry,
    ...(detail.version !== undefined ? { version: detail.version } : {}),
  });
  void moduleController.reloadModule(detail.id);
});

async function bootstrapPortal() {
  configureApiClient({
    fetch: createHttpFetch({
      timeoutMs: 15000,
      getToken: () => localStorage.getItem(PORTAL_USER_STORAGE_KEY),
      onUnauthorized: () => {
        if (!window.location.pathname.startsWith("/login")) {
          const target = `${window.location.pathname}${window.location.search}`;
          window.location.assign(`/login.html?redirect=${encodeURIComponent(target)}`);
        }
      },
    }),
  });

  if (import.meta.env.VITE_ENABLE_MSW === "true") {
    const { worker } = await import("../mocks/browser.ts");
    await worker.start({
      onUnhandledFrame({ frame, defaults }) {
        try {
          if (new URL(frame.url).pathname.startsWith("/api/eap/")) {
            defaults.warn();
          }
        } catch {
          // Silently bypass non-HTTP/non-URL frames
        }
      },
    });
    try {
      const { data } = await getApiClient().GET("/api/eap/portal/modules");
      for (const mod of data?.modules ?? []) {
        registry.updateRemoteEntry?.(mod.id, {
          entry: mod.entry,
          version: mod.version,
        });
      }
    } catch {
      // Fallback to static registry entries if mock fetch fails
    }
  }

  const app = createApp(App);
  app.use(createPersistedPinia());
  app.use(router);
  await router.isReady();
  app.mount("#app");
}

void bootstrapPortal();
