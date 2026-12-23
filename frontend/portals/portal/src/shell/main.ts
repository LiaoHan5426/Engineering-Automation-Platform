import "@eap/theme";
import { createApp } from "vue";
import { createPersistedPinia } from "@eap/stores";
import { createRouter, createWebHistory } from "vue-router";
import { init } from "@module-federation/runtime";
import App from "./App.vue";
import { createPortalRegistry } from "./registry.ts";
import { installRemoteModuleGuard } from "./remote-loader.ts";

init({
  name: "eap_portal",
  remotes: [],
});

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
  ],
});

installRemoteModuleGuard(router, createPortalRegistry());

const app = createApp(App);
app.use(createPersistedPinia());
app.use(router);
app.mount("#app");
