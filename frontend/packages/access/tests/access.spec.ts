import { describe, expect, it } from "vite-plus/test";
import {
  buildIframeSrc,
  buildShellPath,
  createRegistry,
  filterMenus,
  parseShellPath,
  resolveMenuTarget,
  type AppManifest,
  type MenuItem,
} from "../src/index.ts";

const manifests: AppManifest[] = [
  {
    id: "console",
    title: "控制台",
    source: "domain",
    mount: { kind: "iframe", entry: "/domains/console/", keepAlive: true, bridge: true },
  },
  {
    id: "reports",
    title: "报表",
    source: "domain",
    mount: { kind: "iframe", entry: "/domains/reports/", bridge: true },
    permission: "reports:view",
  },
  {
    id: "workbench",
    title: "工作台",
    source: "dsh",
    mount: {
      kind: "iframe",
      entry: "/workbench/",
      singleton: true,
      keepAlive: true,
      bridge: false,
    },
  },
  {
    id: "docs",
    title: "文档",
    source: "external",
    mount: { kind: "link", href: "https://docs.example", target: "_blank" },
  },
];

describe("createRegistry", () => {
  it("looks apps up by id", () => {
    const registry = createRegistry(manifests);

    expect(registry.get("reports")?.title).toBe("报表");
    expect(registry.get("missing")).toBeUndefined();
    expect(registry.list().map((app) => app.id)).toEqual([
      "console",
      "reports",
      "workbench",
      "docs",
    ]);
  });

  it("rejects duplicate ids", () => {
    expect(() => createRegistry([manifests[0]!, manifests[0]!])).toThrow(/duplicate.*console/i);
  });

  it.each(["Console", "1st", "a/b", "", "a b"])("rejects the malformed id %j", (id) => {
    expect(() => createRegistry([{ ...manifests[0]!, id }])).toThrow(/id/);
  });

  it("requires the DSH workbench to be a singleton iframe", () => {
    const workbench = manifests[2]!;
    expect(() =>
      createRegistry([{ ...workbench, mount: { kind: "iframe", entry: "/workbench/" } }]),
    ).toThrow(/singleton/);
  });

  it("rejects empty entries and entries carrying a hash", () => {
    const base = manifests[0]!;
    expect(() => createRegistry([{ ...base, mount: { kind: "iframe", entry: "" } }])).toThrow(
      /entry/,
    );
    expect(() =>
      createRegistry([{ ...base, mount: { kind: "iframe", entry: "/domains/console/#/x" } }]),
    ).toThrow(/entry/);
    expect(() => createRegistry([{ ...base, mount: { kind: "link", href: "" } }])).toThrow(/href/);
  });

  it("validates remote-mf manifests and rejects invalid fields or DSH remote-mf", () => {
    const validMf: AppManifest = {
      id: "admin",
      title: "平台管理",
      source: "module",
      mount: {
        kind: "remote-mf",
        remoteName: "eap_admin",
        entry: "/modules/admin/1.0.0/remoteEntry.js",
        exposedModule: "./entry",
        version: "1.0.0",
      },
    };
    expect(createRegistry([validMf]).get("admin")?.mount.kind).toBe("remote-mf");

    expect(() =>
      createRegistry([
        {
          ...validMf,
          mount: {
            kind: "remote-mf",
            remoteName: "eap-admin",
            entry: "/modules/admin/remoteEntry.js",
            exposedModule: "./entry",
          },
        },
      ]),
    ).toThrow(/remoteName/);

    expect(() =>
      createRegistry([
        {
          ...validMf,
          mount: {
            kind: "remote-mf",
            remoteName: "eap_admin",
            entry: "",
            exposedModule: "./entry",
          },
        },
      ]),
    ).toThrow(/entry/);

    expect(() =>
      createRegistry([
        {
          ...validMf,
          mount: {
            kind: "remote-mf",
            remoteName: "eap_admin",
            entry: "/modules/admin/remoteEntry.js",
            exposedModule: "entry",
          },
        },
      ]),
    ).toThrow(/exposedModule/);

    expect(() =>
      createRegistry([
        {
          ...validMf,
          id: "workbench",
          source: "dsh",
        },
      ]),
    ).toThrow(/singleton/);
  });
});

describe("filterMenus", () => {
  const menus: MenuItem[] = [
    { id: "home", title: "首页", appId: "console", path: "/" },
    {
      id: "analysis",
      title: "分析",
      children: [
        { id: "daily", title: "日报", appId: "reports", path: "/daily" },
        { id: "weekly", title: "周报", appId: "reports", path: "/weekly" },
      ],
    },
    {
      id: "tools",
      title: "工具",
      children: [
        { id: "workbench", title: "工作台", appId: "workbench" },
        { id: "ghost", title: "失效", appId: "removed-app" },
      ],
    },
    { id: "empty-group", title: "空分组", children: [] },
  ];

  it("keeps everything the user can access and prunes unknown apps and empty groups", () => {
    const result = filterMenus(menus, createRegistry(manifests), () => true);

    expect(result.map((item) => item.id)).toEqual(["home", "analysis", "tools"]);
    expect(result[2]!.children!.map((item) => item.id)).toEqual(["workbench"]);
  });

  it("drops items whose app permission is denied, and groups left empty by that", () => {
    const granted = new Set<string>();
    const result = filterMenus(menus, createRegistry(manifests), (permission) =>
      granted.has(permission),
    );

    expect(result.map((item) => item.id)).toEqual(["home", "tools"]);
  });

  it("does not mutate the input tree", () => {
    const snapshot = structuredClone(menus);
    filterMenus(menus, createRegistry(manifests), () => false);

    expect(menus).toEqual(snapshot);
  });
});

describe("resolveMenuTarget", () => {
  const registry = createRegistry(manifests);

  it("returns the app and normalised in-app path", () => {
    expect(
      resolveMenuTarget({ id: "d", title: "日报", appId: "reports", path: "daily" }, registry),
    ).toEqual({
      app: registry.get("reports"),
      path: "/daily",
    });
  });

  it("returns undefined for groups and unknown apps", () => {
    expect(resolveMenuTarget({ id: "g", title: "分组", children: [] }, registry)).toBeUndefined();
    expect(resolveMenuTarget({ id: "x", title: "x", appId: "nope" }, registry)).toBeUndefined();
  });
});

describe("shell paths", () => {
  it.each([
    ["console", undefined, "/app/console"],
    ["console", "/", "/app/console"],
    ["console", "/users/list", "/app/console/users/list"],
    ["console", "users/list", "/app/console/users/list"],
    ["reports", "/daily?date=2026-12-21", "/app/reports/daily?date=2026-12-21"],
  ])("builds %s + %j as %s", (appId, path, expected) => {
    expect(buildShellPath(appId, path)).toBe(expected);
  });

  it("refuses malformed app ids", () => {
    expect(() => buildShellPath("../etc", "/")).toThrow(/id/);
  });

  it.each([
    ["/app/console", { appId: "console", path: "/" }],
    ["/app/console/", { appId: "console", path: "/" }],
    ["/app/console/users/list", { appId: "console", path: "/users/list" }],
  ])("parses %s", (pathname, expected) => {
    expect(parseShellPath(pathname)).toEqual(expected);
  });

  it.each(["/", "/login", "/app", "/app/", "/apps/console", "/app/Console/x"])(
    "returns undefined for %s",
    (pathname) => {
      expect(parseShellPath(pathname)).toBeUndefined();
    },
  );

  it("round-trips", () => {
    expect(parseShellPath(buildShellPath("console", "/a/b"))).toEqual({
      appId: "console",
      path: "/a/b",
    });
  });
});

describe("buildIframeSrc", () => {
  it("puts the in-app path into the hash route", () => {
    expect(buildIframeSrc("/domains/console/", "/users/list")).toBe(
      "/domains/console/#/users/list",
    );
    expect(buildIframeSrc("/domains/reports/", "daily?date=1")).toBe(
      "/domains/reports/#/daily?date=1",
    );
  });

  it("returns the bare entry for the root route", () => {
    expect(buildIframeSrc("/domains/console/", undefined)).toBe("/domains/console/");
    expect(buildIframeSrc("/domains/console/", "/")).toBe("/domains/console/");
  });

  it("keeps entry query strings before the hash", () => {
    expect(buildIframeSrc("/workbench/?embed=1", "/s/1")).toBe("/workbench/?embed=1#/s/1");
  });
});
