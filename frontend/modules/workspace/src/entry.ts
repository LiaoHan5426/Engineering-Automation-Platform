import type { RemoteModuleEntry } from "@eap/access";
import WorkspaceChat from "./views/WorkspaceChat.vue";
import PrototypeStudio from "./views/PrototypeStudio.vue";

const entry: RemoteModuleEntry = {
  id: "workspace",
  routes: [
    {
      path: "/",
      name: "workspace-chat",
      component: WorkspaceChat,
    },
    {
      path: "/prototype",
      name: "workspace-prototype",
      component: PrototypeStudio,
    },
  ],
};

export default entry;
