import "@eap/theme/index.css";
import { createApp, h } from "vue";
import { configureApiClient, getApiClient } from "@eap/api-client";
import { FallbackPage, type FallbackStatus } from "@eap/layout";
import { createHttpFetch } from "@eap/transport";
import {
  installAuthGuard,
  installRemoteModuleGuard,
  isPublicPortalPath,
} from "@eap/portal-runtime";
import { createPersistedPinia } from "@eap/stores";
import { createRouter, createWebHistory } from "vue-router";
import { init } from "@module-federation/runtime";
import App from "./App.vue";
import { createModuleManager, registry, type ModuleVersion } from "./registry.ts";
import { portalAuth } from "../auth.ts";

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

installAuthGuard(router, portalAuth);
const moduleController = installRemoteModuleGuard(router, registry);

const manager = createModuleManager(
  registry,
  async () => {
    const { data } = await getApiClient().GET("/api/eap/portal/modules");
    if (!data?.modules) throw new Error("Module manifest unavailable");
    return data.modules;
  },
  moduleController.reloadModule,
);

interface ModuleUpdateDetail extends ModuleVersion {
  resolve: () => void;
  reject: (reason: unknown) => void;
}

window.addEventListener("eap:module-updated", (event) => {
  const detail = (event as CustomEvent<ModuleUpdateDetail>).detail;
  if (typeof detail?.resolve !== "function" || typeof detail.reject !== "function") return;
  if (!portalAuth.canAccess("admin")) {
    detail.reject(new Error("Forbidden"));
    return;
  }
  void manager.activate(detail).then(detail.resolve, detail.reject);
});

async function bootstrapPortal() {
  // Configure the transport only after MSW has installed its interceptors.
  if (portalAuth.mock) {
    const { startPortalMocks } = await import("../mocks/browser.ts");
    await startPortalMocks();
  }
  configureApiClient({
    fetch: createHttpFetch({
      timeoutMs: 15000,
      onUnauthorized: () => {
        if (
          window.location.pathname.startsWith("/app/") &&
          !isPublicPortalPath(window.location.pathname)
        ) {
          portalAuth.logout();
          const target = `${window.location.pathname}${window.location.search}`;
          window.location.assign(`/login.html?redirect=${encodeURIComponent(target)}`);
        }
      },
    }),
  });

  try {
    await manager.initialize();
  } catch {
    console.warn("Module manifest unavailable; using configured portal entries");
  }

  const app = createApp(App);
  app.use(createPersistedPinia());
  app.use(router);
  await router.isReady();
  app.mount("#app");
}

void bootstrapPortal();
