import type { RemoteModuleEntry } from "@eap/access";
import WebsiteHome from "./views/WebsiteHome.vue";

const entry: RemoteModuleEntry = {
  id: "website",
  routes: [
    {
      path: "/",
      name: "website-home",
      component: WebsiteHome,
    },
  ],
};

export default entry;
