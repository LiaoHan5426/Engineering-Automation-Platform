import type { RemoteModuleEntry } from "@eap/access";
import AdminModules from "./views/AdminModules.vue";

const entry: RemoteModuleEntry = {
  id: "admin",
  routes: [
    {
      path: "/",
      name: "admin-modules",
      component: AdminModules,
    },
  ],
};

export default entry;
