import type { RemoteModuleEntry } from "@eap/access";
import ConsoleHome from "./views/ConsoleHome.vue";
import ConsoleUsers from "./views/ConsoleUsers.vue";

const entry: RemoteModuleEntry = {
  id: "console",
  routes: [
    {
      path: "/",
      name: "console-home",
      component: ConsoleHome,
    },
    {
      path: "/users",
      name: "console-users",
      component: ConsoleUsers,
    },
  ],
};

export default entry;
