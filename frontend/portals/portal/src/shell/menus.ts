import type { MenuItem } from "@eap/access";

/** 使用入口空间菜单（日常研发：对话与代码、原型搭建、DSH 工作台） */
export const WORKSPACE_MENUS: MenuItem[] = [
  {
    id: "menu-workspace",
    title: "使用入口",
    children: [
      { id: "menu-workspace-chat", title: "对话与代码", appId: "workspace", path: "/" },
      {
        id: "menu-workspace-prototype",
        title: "原型搭建器",
        appId: "workspace",
        path: "/prototype",
      },
    ],
  },
  {
    id: "menu-dsh",
    title: "DSH 引擎",
    children: [{ id: "menu-workbench", title: "DSH 工作台", appId: "workbench" }],
  },
];

/** 管理控制台空间菜单（业务治理 + 平台模块版本治理） */
export const ADMIN_MENUS: MenuItem[] = [
  {
    id: "menu-console",
    title: "业务控制台",
    children: [
      { id: "menu-console-overview", title: "概览", appId: "console", path: "/" },
      { id: "menu-console-users", title: "用户与权限", appId: "console", path: "/users" },
    ],
  },
  {
    id: "menu-admin",
    title: "平台管理",
    children: [{ id: "menu-admin-modules", title: "模块版本治理", appId: "admin", path: "/" }],
  },
];

export const ALL_PORTAL_MENUS: MenuItem[] = [...WORKSPACE_MENUS, ...ADMIN_MENUS];
