import type { RemoteModuleEntry } from "@eap/access";
import ConsoleHome from "./views/ConsoleHome.vue";

const entry: RemoteModuleEntry = {
  id: "console",
  routes: [
    {
      path: "/",
      name: "console-home",
      component: ConsoleHome,
    },
  ],
};

export default entry;
