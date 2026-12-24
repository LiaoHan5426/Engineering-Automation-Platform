# 自有工具前端门户与动态模块基座方案（MF Vite + 异构应用 iframe）

> 状态：**方案已定稿；P1、前置纯 TS 包及 P2 基座与 4 个 MF 模块基础界面已落地，待接入 MSW、鉴权守卫与真实 Host/E2E 闭环**（2026-12-21 初版，2026-12-23 演进定稿，2026-12-24 基础界面落地更新）。本文不改变 [架构](architecture.md) 中“DSH 工作台唯一生产路径”的约束，只在其外层补一层自有门户基座。
> 依据：当前 `frontend/` 源码（main 工作区，基线 `dsh-v0.3.0-rc.4`）、参考工程 `I:\yinhai\demo1.5.2`、[vue-vben-admin `internal/vite-config`](https://github.com/vbenjs/vue-vben-admin/tree/main/internal/vite-config)（main 分支）、[《探索微前端架构》读书笔记](https://justin3go.com/notes/%E5%BE%AE%E5%89%8D%E7%AB%AF%E8%AE%BE%E8%AE%A1%E4%B8%8E%E5%AE%9E%E7%8E%B0/04%E6%8E%A2%E7%B4%A2%E5%BE%AE%E5%89%8D%E7%AB%AF%E6%9E%B6%E6%9E%84)。

---

## 0. 结论摘要

1. **现状**：`frontend/apps/` 里真正可运行的只有 `web`（包名 `@deepseek-ai/dsh-web-frontend`，DSH 工作台壳）和 `desktop`（`@deepseek-ai/dsh-desktop`，DSH Electron 壳）。两者都是 **DSH 的入口**，不是“自有工具”的入口；`console`、`prototype` 只有两行占位代码；`packages/@eap/*`（ui、layout、stores、theme、preferences 等）没有任何真实应用消费。
2. **方案（同栈动态模块联邦 + 异构应用 iframe 混合基座）**：
   - 新增与 `packages/` 同级的 **`portals/`（基座父级目录）** 与 **`modules/`（业务模块父级目录）**：
     - `portals/portal` 是常驻的平台基座（MF Host：`index.html` Shell + `src/login/index.html` 登录入口 + 菜单/多标签/动态加载器 + `IframeHost`）；
     - 仓库内**同源、同技术栈（Vue 3 + `@eap/ui`）的自有模块**（`modules/website` [采用类似 `deepseek-harness/website` 风格的介绍门户，非独立 SSG 站点]、`modules/admin`、`modules/console`、`modules/workspace` [含 Codex 式聊天/Code 与基于 `@eap/ui` 的 Axure RP 式原型搭建器]）各自独立构建为 **MF Remote**（`@module-federation/vite`）；基座在运行时通过 `@module-federation/runtime` 拉取控制面模块清单动态挂载路由，共享同一个 Vue / `@eap/ui` / Pinia 单例，**无 iframe 弹层裁切与内存倍增问题，且支持由 `admin` 动态替换/升级模块版本而无需重发基座**；
     - **DSH 工作台与外部异构应用**仍以 `iframe` 挂进基座，DSH 工作台不改源码。
3. **DSH 仍不引入** qiankun 或 Module Federation：DSH 工作台依赖 Host 注入的 `__DSH_BOOT__`、自己的 Vue 共享模块身份（`PLATFORM_MODULES` + `resolve.dedupe`）和动态 ESM 插件加载器；因此**`@module-federation/vite` 严格限定用于 `portals/*` 与 `modules/*`**，绝对不进入 `dsh-packages/` 和 `apps/web`。DSH 完整工作台继续走 `iframe` 零改动隔离；理想情况下 EAP 后续仅选择性复用 `dsh-packages/vue-ui/*` 中的部分展示模块。
4. **工程整改**：扩展 `internal/vite-config`（`@eap/vite-config`），支持基座（MPA 多入口 + MF Host）与业务模块（MF Remote 构建）以及包级配置（Library）；DSH 工作台和 DSH 客户端插件继续用 `@eap/dsh-pack`，两套构建边界不混用。`apps/web`、`apps/desktop`、`apps/desktop-host` 在基座跑通后（P4）迁到 `dsh-packages/apps/`，让 `apps/` 与 `portals/`、`modules/` 分界清晰。
5. **桌面与后端演进**：桌面先 D1（工作台仍是主窗口，门户独立视图），再 D2（并明确与 [target-architecture](target-architecture.md) §4.5 Local Host 的长期整合边界）；前端通过 OpenAPI 契约与 `/api/eap/*` 统一前缀解耦后端，支持前期 Python 快速原型验证、后期平滑切换至 **Spring Boot 4 + JDK 25** 生产控制面。

---

## 1. 现状诊断

### 1.1 `frontend/apps/`

| 目录 | 包名 | 实际角色 | 问题 |
| --- | --- | --- | --- |
| `apps/web` | `@deepseek-ai/dsh-web-frontend` | DSH Web 工作台壳：`src/main.ts` 只做 `new AppWebEntry(el).run()`；`vite.config.ts` 约 480 行，含 Host 桥接、`rejectStandaloneServe`、preview 页、vendor 分包、Vue dedupe | 是 DSH 产品壳，裸 Vite 会被拒绝启动；不能承载菜单、权限、多应用 |
| `apps/desktop` | `@deepseek-ai/dsh-desktop` | DSH Electron 壳，主窗口直接服务 `dsh-web-frontend/dist`（`src/main.ts` 约 850 行处 `serveWebDocument`） | 桌面入口等同 DSH 工作台，没有自有工具位置 |
| `apps/desktop-host` | `@deepseek-ai/dsh-desktop-host` | 上游原样复用，已在 workspace 中排除（`!apps/desktop-host`） | 放在 `apps/` 下容易误认为自有应用 |
| `apps/console` | `@eap/console` | 仅 `src/main.ts` 导出 `APP_ID` | 占位，无 `index.html` / `vite.config.ts` |
| `apps/prototype` | `@eap/prototype` | 同上 | 占位 |

结论：`apps/` 混放了“DSH 宿主入口”和“自有应用占位”，没有一个面向自有工具的可运行入口。

### 1.2 `frontend/internal/`

| 目录 | 包名 | 角色 |
| --- | --- | --- |
| `dsh-pack` | `@eap/dsh-pack` | DSH 专用：客户端插件打包（`pack.client`）、Host 联调（`dev-web.ts` / `dev-desktop.ts`）、构建环境 define |
| `dsh-overrides` | `@eap/dsh-overrides` | DSH 专用：S2 tarball 同步、上游基线升级、覆盖校验 |
| `lint-configs/*` | `@eap/{commitlint,oxfmt,oxlint}-config` | 通用 |
| `node-utils` | `@eap/node-utils` | 通用（已有 `findMonorepoRoot`） |
| `tsconfig` | `@eap/tsconfig` | 通用（`base` / `browser` / `node` / `vue-app`） |

缺口：**没有面向普通 Vue 应用/库的共享 Vite 配置**。`packages/layout`、`packages/ui` 各自手写 `vite.config.ts`（插件、jsdom、coverage 重复），新应用只能复制粘贴。

### 1.3 `frontend/packages/`

`@eap/{api-client, layout, preferences, stores, theme, transport, ui, utils}` 已按 vben 风格拆好（`layout` 有 `AppShell.vue`、`stores` 依赖 pinia、`ui` 依赖 reka-ui / vxe-table），`transport` 和 `api-client` 仍是 Stage 0 骨架。目前**没有任何 app 依赖它们**，只靠单测维持。

---

## 2. 目标与约束

**目标**

- 有一个“自己用的工具平台”入口：登录、菜单、多标签、主题/语言、权限，可以持续加入自有工具。
- DSH 工作台作为平台里的一个应用存在，与自有工具并列。
- 每个业务域可独立开发、独立加载，单个业务域崩溃不拖垮门户。

**必须保持的约束**（来自 `AGENTS.md` 与 [architecture.md](architecture.md)）

- DSH 工作台仍走唯一生产路径：官方 Host 注入启动清单 → Web Shell → Cordis → Vue Slot Renderer。门户**不能**用裸 Vite 页面或自建 Store 替代它。
- 不重建 Session / Workspace / RPC 的第二状态源。门户的 Pinia 只管门户自己的用户、菜单、标签、偏好，**不镜像 DSH Session**。
- 保留 `vp`（Vite+ CLI）；不引入 React Runtime / Bridge。
- 官方 Core、Cordis、Host、`client/web` 尽量原样；接入 DSH 优先“零改动”。

---

## 3. 方案比较

### 3.1 候选

| 方案 | 隔离方式 | 对 DSH 工作台的接入成本 | 自有工具体验 | 主要代价 |
| --- | --- | --- | --- | --- |
| A. 单体 SPA | 无（同一 Vue 应用） | **不可行**：工作台需要 Host 注入和独立 Vue 共享模块身份，无法作为路由组件嵌入 | 最好（共享状态、无重复加载） | 所有工具耦合同一构建与依赖版本 |
| B. 纯 MPA 门户 + 全量 iframe | 浏览器 iframe（独立 JS 全局、CSS、Vue 实例） | **零改动**：iframe 指向 Host 提供的工作台页面即可 | 差-中：弹层被限制在内容区、重复初始化运行时、难以实现基于 `@eap/ui` 的同栈原型编排 | 仅适合异构或需强隔离的应用，同栈业务模块存在过度隔离代价 |
| C. JS 沙箱微前端（qiankun 3 / micro-app 默认模式） | 同一 document 内的 JS 沙箱 + 样式隔离 | **高**：qiankun 3 已有原生 ESM 沙箱，但子应用必须导出生命周期（工作台入口 `AppWebEntry.run()` 没有），并依赖 Host 注入的启动清单 | 好 | 需改造工作台入口，另有 Firefox 不支持、开发期无 HMR 等限制 |
| D. iframe 型微前端（wujie） | JS 在 iframe 执行，DOM 渲染到主文档 WebComponent | 中：理论上可承载，但工作台的启动清单注入、全局事件和 dockkit portal 是否兼容需要 PoC | 好（弹层天然可覆盖、`alive` 保活） | 新增框架依赖；`alive` 模式下路由与多实例管理受限 |
| E. **混合基座：`@module-federation/vite`（同栈模块）+ `iframe`（DSH/外部）（采用）** | 自有同栈模块共享 Vue / `@eap/ui` 单例并通过 `@module-federation/runtime` 动态加载；DSH 工作台与外部应用走 `iframe` | **零改动**：DSH 仍走 `iframe`，完全不启用 MF，不碰 `PLATFORM_MODULES` | **最好**：共享 `@eap/ui` 无弹窗裁切，支持 `admin` 运行时热升级业务模块且无需重发基座 | 需在 `portals/` 与 `modules/` 中维护 `shared` 依赖协商与 CSS 作用域规范（不可越界到 `dsh-packages/`） |

> 说明：qiankun 与 wujie 的行为已用 Context7 核对官方文档。**判断**：不能一刀切——DSH 工作台自带运行时，必须走 `iframe` 保持零改动；而 `admin`、`console`、`workspace`（含基于 `@eap/ui` 的原型搭建器）属于同源同技术栈自有模块，采用 `@module-federation/vite` + `@module-federation/runtime` 才能兼顾“无隔离损耗的 `@eap/ui` 体验”与“Admin 动态替换升级不重发基座”。

### 3.2 拆分方式：纵向拆分

参考《微前端设计与实现》第 4 章的决策框架，先在“纵向拆分”和“横向拆分”之间选：

| | 纵向拆分（采用） | 横向拆分 |
| --- | --- | --- |
| 组合方式 | App shell 一次加载一个微前端（一个视图对应一个业务域） | 同一视图由多个团队的微前端拼接 |
| 适用 | 团队熟悉 SPA、需要一致的 UI/UX、首次做微前端 | 子业务在多视图复用、强 SEO、几十人以上协作、多租户定制 |
| 本项目 | 自用工具、团队小、一个标签页就是一个业务域 | 不需要 |

从书中吸收、并写进本方案的规则：

- **App 基座常驻、职责最小**：只负责初始用户状态、全局配置、按路由动态加载/卸载 MF 业务模块（`modules/*`）或挂载隔离应用（`iframe`）、错误兜底与可观测性。
- **App 基座不是业务交互层**：基座只提供共享单例（`vue`、`@eap/ui`、`@eap/stores`、`@eap/preferences`）与路由/菜单容器，不包含具体业务逻辑；`modules/*` 之间禁止源码级直接 import，跨模块跳转通过基座路由与 URL 参数完成。
- **按业务意图与发布边界拆分**：登录独立为 `login.html`，未登录用户访问 `/`（`modules/website`）时不校验后台会话、不提前拉取 `admin`/`console`/`workspace` 的 `remoteEntry.js`；认证通过后再按权限按需加载对应 `modules/*`。
- **同栈模块用 MF、异构应用用 iframe**：自有同栈模块统一 Vue 3 + `@eap/ui` 走 `@module-federation/vite`；DSH 工作台与外部系统走 `iframe`，两者边界不混用。

一处有意的偏离：书中建议 shell 尽量用原生 JS、不绑定框架。本方案的基座仍用 Vue，以便与 `modules/*` 共享 `@eap/ui` / `@eap/layout` / `@eap/stores` 单例；为此约束 `portals/portal` 只依赖 `packages/*`，不依赖任何 `modules/*` 代码。

### 3.3 ta404 demo（`I:\yinhai\demo1.5.2`）的机制与取舍

**它怎么做的**

- `index.html` 是门户壳（`@yh/cli-pages-index`），其余每个模块一个 HTML（`sysmg.html`、`orguser.html`……），模块以 workspace 包 `pages/*`（`@yh/cli-pages-*`）组织。
- 菜单 `url` 形如 `sysmg.html#/dictionary-manager`，`menuUtils.js` 把它拆成 `module` + `part`，按 `module` 缓存一个 iframe：切换标签只 `display:none/block`，关闭标签时删除 iframe（`iframeList.vue`）。
- 子页通过 `top.indexTool.openTabMenu / closeTabMenu / reload / gotoLogin` 直接调用门户对象（`js/tools.js`），门户通过 `window.sendMessage(module, 'window_refresh')` 通知子页。
- 构建：开发期一个 Vite 服务器 + `vite-plugin-virtual-html` 托管所有 HTML；生产可用 `build-vite/build-mpa.ts` 逐页单独构建，每页 `assetsDir = assets-{page}`。
- `viteCommonConfig.ts` 集中配置别名、HTML 标题、需要构建的页面；`multipleService.config.ts` 向指定 HTML 注入脚本。

**沿用**

- 门户入口（`index.html` + `login.html`）的 MPA 分离，以及外部/异构应用通过 `iframe` 标签保活与关闭释放。
- 菜单数据驱动挂载，新增模块只需登记。
- 集中式构建配置（对应本文的 `@eap/vite-config`）。

**改进**

| ta404 做法 | 问题 | 本方案 |
| --- | --- | --- |
| `top.indexTool.xxx()` 直接访问父窗口对象 | 只能同源；无类型、无版本；子页与门户实现强耦合 | 同栈 `modules/*` 直接共享基座单例与路由；外部受控 `iframe` 走 `@eap/app-bridge`（`postMessage` + 版本化信封 + origin 校验） |
| 菜单 `url` 字符串拼 `xxx.html#/route` | 难做权限、深链和 URL 同步 | 结构化 `appId + path` |
| 模块粒度偏细且全走 `iframe`（系统管理、组织、日志……各一个 HTML） | 每个 `iframe` 重复初始化 Vue 与组件库、弹层受限 | 自有同栈模块按业务域拆为 `modules/*`（MF Remote，共享 Vue / `@eap/ui` 单例），仅 DSH 与外部系统走 `iframe` |
| `pages.json` 组件覆盖机制 | 为“框架产品 + 项目二开”设计，本仓库自持源码无需此层 | 不引入 |
| 逐页串行 `vite build`，每页独立 `assets-{page}` | 构建慢，vendor 每页重复一份，浏览器缓存无法跨页复用 | `modules/*` 独立产出 `remoteEntry.js` 并通过 MF `shared` 协商复用基座的 Vue / `@eap/ui` 单例，支持 Admin 单独热替换升级 |

---

## 4. 架构设计

### 4.1 总体

```mermaid
flowchart LR
  subgraph Browser["浏览器 / 桌面窗口"]
    L["portals/portal/src/login/index.html<br/>登录入口"]
    subgraph Shell["portals/portal/index.html：App 基座（MF Host）"]
      M[菜单 / 多标签 / 偏好 / MF Runtime]
      R[同栈动态路由容器]
      F[IframeHost 保活池]
    end
    R -- "registerRemotes + loadRemote<br/>共享 vue / @eap/ui / @eap/stores" --> M0["modules/website（介绍门户）"]
    R --> M1["modules/admin（平台管理与模块升级）"]
    R --> M2["modules/console（业务控制台）"]
    R --> M3["modules/workspace（聊天/Code + @eap/ui 原型器）"]
    F --> W["iframe: DSH 工作台<br/>@deepseek-ai/dsh-web-frontend"]
    F --> X["iframe: 外部工具 / 旧系统"]
  end
  M0 -- 跳转登录 --> L
  L -- 登录成功跳转 --> Shell
  M1 & M2 & M3 -- "REST / SSE (/api/eap/*)" --> G[控制面网关<br/>Python MVP → Spring Boot 4 / JDK 25]
  L -- "REST (/api/eap/*)" --> G
  W -- "/api /api/remote.mux /plugins /connect" --> H[官方 DSH Host]
```

- **App 基座（`portals/portal`）** 拥有：菜单/权限过滤、多标签、主题与语言偏好、动态模块清单加载器（`@module-federation/runtime`）、`IframeHost`、会话过期处理。不写死业务模块路由。
- **自有业务模块（`modules/*`）** 拥有：各自独立的 `vite.config.ts`（`defineModuleConfig`）、路由树与页面；打包产出 `remoteEntry.js`，由 `admin` 动态注册版本与回滚，无需重新构建基座；同时支持独立 dev server 调试。
- **DSH 工作台** 拥有：Session、Workspace、RPC、插件全部状态；基座只通过 `IframeHost` 控制它的创建、显示与隐藏，**不与它交换业务状态**（`bridge: false`）。若 `workspace` 需要复用 `dsh-packages/vue-ui/*` 中的界面能力，**严禁 `modules/*` 直接依赖绑定了 `dsh-client-store` 或 Cordis `ctx` 的包**，必须将需复用的展示组件抽离为无状态纯展示组件放入 `packages/ui`（由 P4 `check:boundaries` 拦截）。

### 4.2 应用注册表与菜单模型

```ts
type AppMount =
  /** 同栈 MF 远程模块：modules/*，支持 Admin 动态切换版本与入口 URL */
  | {
      kind: "remote-mf";
      remoteName: string; // 如 "eap_console"
      entry: string; // 如 "/modules/console/1.0.0/remoteEntry.js"
      exposedModule: string; // 如 "./entry"
      version?: string;
    }
  /** iframe：DSH 工作台、外部页面或需强隔离的独立页面 */
  | {
      kind: "iframe";
      entry: string;
      keepAlive?: boolean;
      singleton?: boolean; // 工作台必须 true，避免多条 Host 连接
      bridge?: boolean; // 外部受控应用 true，工作台/不可信外部页面 false
      allow?: string;
      sandbox?: string;
    }
  /** 外链：新窗口或弹窗 */
  | { kind: "link"; href: string; target?: "_blank" | "popup" };

interface AppManifest {
  id: string;
  title: string;
  icon?: string;
  /** 来源：同栈动态模块 / 独立 apps/* / DSH / 外部 */
  source: "module" | "app" | "dsh" | "external";
  mount: AppMount;
  permission?: string;
}

interface MenuItem {
  id: string;
  title: string;
  icon?: string;
  appId?: string;
  /** 业务域内部路径，例如 "/users/list" */
  path?: string;
  children?: MenuItem[];
}
```

shell URL：`/app/:appId/:path(.*)*`（其中 `appId` 对应 `remote-mf` 模块或 `iframe` 应用）。
- 当 `mount.kind === "remote-mf"` 时，基座通过 `@module-federation/runtime` 动态加载 `remoteEntry.js` 并将其路由子树挂载进当前 Vue Router（无需 iframe，`@eap/ui` 弹窗/下拉与全局快捷键原生贯通）。
- 当 `mount.kind === "iframe"` 时（DSH 工作台、外部应用），`IframeHost` 按 `appId` 找到或创建 iframe，把 `path` 作为 hash 路由传入。

### 4.3 业务模块拆分粒度与独立构建

- **平台基座（`portals/portal`）**：包含 `index.html`（MF Host Shell，支持匿名访问的门户落地页路由与登录后工作台壳）与 `src/login/index.html`（独立登录入口）。
- **可热插拔业务模块（`modules/*`）**：一个业务模块 = 一个独立 MF Remote 包（产出 `remoteEntry.js`），共享基座的 `vue`、`vue-router`、`pinia`、`@eap/ui` 等单例，均可由 `admin` 动态替换升级：
  - `modules/website`：产品介绍门户（采用类似 `deepseek-harness/website` 风格，使用 `@eap/ui` 与同栈技术实现，而非独立 SSG 站点）；
  - `modules/admin`：平台级管理与**模块版本治理**（上传/切换/灰度/回滚各业务模块的 `entry` URL 与版本）；
  - `modules/console`：业务控制台（用户、权限、知识库、规则、专家、审计）；
  - `modules/workspace`：使用入口（Codex 式聊天/Code + 基于 `@eap/ui` 的 Axure RP 式原型搭建器；若原型画布未来需要独立升级节奏，可按相同 MF Remote 规范拆为 `modules/prototype`）。
- **热升级与共享依赖红线**：
  - **共享包兼容红线**：只有当 `modules/*` 的变更**不依赖 `packages/*`（`shared` 单例）新增导出或破坏性 API** 时，才支持由 `admin` 单独热替换升级；一旦 `@eap/ui`、`@eap/stores` 等共享包发生 API 变更，必须同步构建并发布 `portals/portal` 基座。
  - **样式与缓存隔离**：同栈 `modules/*` 共享同一 `document`，各模块必须使用 `<style scoped>` 或 CSS Modules（禁止裸写全局样式覆盖 `@eap/ui` token）；产物 URL 必须携带版本号或 content hash（如 `/modules/console/1.0.2/remoteEntry.js`）防止强缓存旧入口。
  - **匿名与鉴权边界**：`modules/website` 标记 `requiresAuth: false`，未登录访问 `/` 时不触发后台会话拦截，也不预加载后台模块的 `remoteEntry.js`。

### 4.4 IframeHost（保活池，仅用于 DSH 工作台与外部应用）

- 仅对 `kind: "iframe"` 的应用启用（主要是 `dsh-workbench` 与外部系统）；同栈 `modules/*` 不走 `IframeHost`。
- 以 `appId`（`singleton`）或 `appId + 实例键` 为 key 缓存 iframe；工作台固定保活。
- **隐藏方式需要 PoC-1**：对比 `display:none` 与 `visibility:hidden` + 绝对定位移出视口，确保工作台 WebSocket 心跳与流式渲染不被节流。
- 组件放在 `portals/portal/src/shell/frame/`；出现第二个消费者再提取到 `packages/`。

### 4.5 `@eap/app-bridge`（仅用于 `iframe` 应用）

同栈 `modules/*` 直接通过 `@eap/stores`、`vue-router` 与共享 `@eap/ui` 协作，**不需要走 `app-bridge`**；`@eap/app-bridge` 仅保留给未来接入的受控 `iframe` 外部应用（纯 TypeScript、无 Vue 依赖）。

- **原型 → 工作台交接深链**（衔接 [target-architecture](target-architecture.md) §4.4）：`modules/workspace` 内的原型搭建器提交交接并由控制面创建 `isSeeded: true` 会话后，直接调用基座路由跳转到 `workbench` 并传入只读会话定位参数（如 `?sessionId=...`）；工作台保持 `bridge: false` 与官方入口零改动。

### 4.6 会话、主题与语言

- **会话**：`portals/portal/src/login/index.html` 负责登录（开发与构建均通过 `/login.html` 或 `/login` 访问），成功后跳转 `index.html`；基座启动时校验会话，失效则回到 `/login.html`。同栈 `modules/*` 直接复用同源 Cookie / 控制面会话。DSH Host 自有的 `/?token=` 交换流程保持不变，见 PoC-2。
- **主题/语言**：同栈 `modules/*` 直接共享基座 `@eap/preferences` 与 `@eap/theme` 单例，实时同步；DSH 工作台使用自己的 `ui-theme` 与设置页，首版不同步。

### 4.7 部署拓扑与 Admin 动态升级链路

生产推荐**同源**部署（由控制面网关或静态服务器反代）：

| 路径 | 指向 | 说明 |
| --- | --- | --- |
| `/`、`/app`、`/app/*`、`/index.html` | `portals/portal/dist/index.html` | App 基座（MF Host，含共享 `vue` / `@eap/ui` chunk，`/` 可默认挂载 `modules/website`） |
| `/login.html`、`/login` | `portals/portal/dist/login.html` | 登录入口（源码位于 `src/login/index.html`，通过 `@eap/vite-config` 别名映射） |
| `/modules/<id>/<version>/*` | 各 `modules/<id>/dist` 静态产物 | **由 Admin 动态上传/切换版本的 MF Remote 产物（含 `remoteEntry.js`）**，不随基座重发 |
| `/api/eap/*` | 控制面网关（Python MVP → **Spring Boot 4 + JDK 25**） | 统一业务 API、SSE、以及 `GET /api/eap/portal/modules` 模块版本清单 |
| `/workbench/` | 反代到 DSH Host 的 `/` | DSH 工作台（`iframe`），Host 注入 `__DSH_BOOT__` |
| `/api`、`/api/remote.mux`（WS）、`/plugins`、`/connect`、`/open-in-app` | DSH Host | 工作台以根路径绝对访问这些地址，反代保留在根路径，与 `/api/eap/*` 隔离 |

上游 `packages/host/webserver/src` 中未发现 `X-Frame-Options` / `frame-ancestors`，也没有 base path 配置，所以工作台**可以被嵌入**，但**不能直接改挂在子路径**，只能靠上表的反代组合；能否跑通见 PoC-2。若 PoC-2 实测发现工作台内部存在跳转 `/` 的逻辑（导致 iframe 内套娃加载）或 Cookie/API 鉴权互相污染，生产备选方案为**同站不同子域名**（如门户 `portal.eap.local` + 工作台 `workbench.eap.local`，同站 Cookie 设置主域共享）。

开发期：`portals/portal` 与需要联调的 `modules/*` 各自启动 dev server，基座通过 `@module-federation/runtime` 连接本地或远端 `remoteEntry.js`（未联调的模块可直接指向已发布的测试版本地址）；工作台仍由 `VITE_WORKBENCH_URL` 直连 `vp run dev`。

### 4.8 桌面端（已定：先 D1，再 D2）

当前桌面主窗口的 `webPreferences` 没有开启 `nodeIntegrationInSubFrames`（`apps/desktop/src/main.ts` 约 298–305 行），preload 只在主 frame 暴露 `dshDesktopBoot`（`src/preload-app.ts`）。工作台的 `src/main.ts` 靠 `globalThis.dshDesktopBoot` 判断桌面启动，**放进 iframe 后桌面启动链路会断**。

| 选项 | 做法 | 结论 |
| --- | --- | --- |
| D1（第一步） | 主窗口仍是工作台；门户以独立窗口或 `WebContentsView` 打开，门户菜单中的“工作台”项聚焦主窗口而不是再开 iframe | **采用**：改动最小，不碰工作台启动链路 |
| D2（目标） | 主窗口加载门户；工作台作为 `WebContentsView` 叠放在内容区（桌面已在 `platform-view.ts` 使用 `WebContentsView`） | **随后推进**：体验统一，需要窗口布局改造与 PoC |
| D3 | 开启 `nodeIntegrationInSubFrames` 让 preload 进 iframe | **不采用**：preload 会进入所有子 frame，包括外部页面 |

D1 要求门户注册表能区分运行环境：桌面端把工作台的 `mount` 换成“聚焦宿主窗口”的动作，Web 端仍是 iframe。长期演进需与 [target-architecture](target-architecture.md) §4.5 的 **Local Host** 形态裁决（LK-23）协同：桌面端壳（`apps/desktop`）短期承担 D1/D2 窗口承载，长期按阶段 1.5 ADR 决定是内置 Local Host 守护进程还是与其独立并行。

---

## 5. 包与目录整改方案

### 5.1 目标目录

```text
frontend/
├── portals/                       # 新：平台基座父级目录（MF Host）
│   └── portal/                    # @eap/portal（Shell + login.html + MF Runtime + IframeHost）
├── modules/                       # 新：可热插拔同栈业务模块父级目录（MF Remote，支持 Admin 动态升级）
│   ├── website/                   # @eap/module-website（类似 deepseek-harness/website 风格的介绍门户）
│   ├── admin/                     # @eap/module-admin（平台管理 + 模块版本注册/切换/回滚）
│   ├── console/                   # @eap/module-console（业务控制台）
│   └── workspace/                 # @eap/module-workspace（Codex 式聊天/Code + 基于 @eap/ui 的 Axure 式原型搭建器）
├── apps/                          # P4 迁出前的 DSH 宿主入口（P4 后可按需清空或仅留独立非基座应用）
├── dsh-packages/
│   ├── apps/                      # P4 迁入：DSH 宿主入口（web / desktop / desktop-host）
│   │   ├── web/                   # @deepseek-ai/dsh-web-frontend（包名不变）
│   │   ├── desktop/               # @deepseek-ai/dsh-desktop（包名不变）
│   │   └── desktop-host/          # 仍排除出 workspace
│   ├── bundle/ client/ vue-ui/ extensions/ experimental/ host/ test-support/   # DSH 四层覆盖包（可被选择性复用）
├── internal/
│   ├── vite-config/               # 扩展：definePortalConfig（MF Host + MPA）/ defineModuleConfig（MF Remote）/ defineLibraryConfig
│   ├── dsh-pack/                  # 不变：DSH 工作台与客户端插件构建、Host 联调
│   ├── dsh-overrides/             # 不变
│   ├── lint-configs/              # 不变
│   ├── node-utils/                # 小幅扩展（readPackageJSON 等）
│   └── tsconfig/                  # 小幅扩展（web-app 预设可复用 vue-app.json）
└── packages/                      # 共享基础包（在 MF 中作为 singleton shared，不直接作为业务模块）
    ├── app-bridge/                # 保留给外部受控 iframe 应用
    ├── access/                    # 扩展：支持 remote-mf / iframe / link 注册表与权限过滤
    ├── layout/ ui/ theme/ utils/ preferences/ stores/ transport/ api-client/
```

### 5.2 `apps/`、`portals/`、`modules/` 逐项处置

| 目录 | 处置 | 时机 | 备注 |
| --- | --- | --- | --- |
| `portals/portal`（新） | MF Host 门户基座（Shell + `login.html`） | P2 | 由原规划 `apps/portal` 调整至此 |
| `modules/admin`（新） | 平台管理与模块版本动态切换/升级入口（MF Remote） | P2 | — |
| `modules/console`（替换原 `apps/console`） | 业务控制台（MF Remote）；迁移后删除占位包 `@eap/console` | P2 | 现有 `apps/console` 只有一行 `APP_ID` |
| `modules/workspace`（整合原 `apps/prototype`） | 使用入口：Codex 式聊天/Code + 基于 `@eap/ui` 的 Axure RP 式原型搭建器（MF Remote）；迁移后删除占位包 `@eap/prototype` | P2 | 若原型器后续需独立发布节奏，可随时拆为 `modules/prototype` |
| `modules/website`（新） | 类似 `deepseek-harness/website` 风格的介绍门户（MF Remote，纳入基座并支持 Admin 热升级） | P2/P3 | 置于 `modules/` 下复用 `@eap/ui` 与同栈技术，非独立 SSG 站点 |
| `apps/web` | 保留包名，作为基座中的 `dsh-workbench`（`kind: "iframe"`）；P4 迁到 `dsh-packages/apps/web` | P4 | 包名不能改；约 61 个文件引用 `apps/web` 路径，门户跑通后一次性迁出 |
| `apps/desktop` | 保留；P4 迁到 `dsh-packages/apps/desktop`；桌面集成按 4.8 | P4 / P5 | 约 74 个文件引用 `apps/desktop` 路径 |
| `apps/desktop-host` | 随 desktop 迁移，继续排除出 workspace | P4 | 维持上游原样复用 |

**P4 为什么放在门户跑通之后**：在完整 EAP 规划中，DSH 原生完整界面后续可能不会直接使用（理想情况下仅复用部分界面模块），将 DSH 宿主入口收归 `dsh-packages/apps/` 有利于保持 `apps/`、`portals/`、`modules/` 分界清晰。但该迁移牵动 `dsh-pack` 联调脚本、lint 配置、桌面打包测试与大量文档路径，因此先让门户跑通，再一次性迁移，风险最低。

### 5.3 `portals/portal` 与 `modules/*` 结构

```text
portals/portal/
├── index.html                    # App 基座入口（MF Host）→ /src/shell/main.ts
├── vite.config.ts                # definePortalConfig（MF Host + shared 单例 + MPA index/login）
└── src/
    ├── shell/                    # 路由、@module-federation/runtime 加载器、@eap/layout、IframeHost
    ├── login/                    # index.html + main.ts / App.vue，只依赖 @eap/ui、@eap/transport
    └── mocks/                    # MSW handlers（静态模块清单 /api/eap/portal/modules、菜单、用户）

modules/<name>/                   # admin / console / workspace
├── vite.config.ts                # defineModuleConfig（MF Remote，产出 remoteEntry.js，shared 声明与基座一致）
└── src/
    ├── entry.ts                  # 导出 { id, routes, menus, setup } 供基座动态注册
    └── views/
```

约束：`portals/portal` 与 `modules/*` 之间**禁止在源码层直接互相 import**，只能共同依赖 `packages/*`（**禁止 `modules/*` 直接依赖绑定了 `dsh-client-store` 或 Cordis `ctx` 的 `dsh-packages/*`，需复用的展示组件应抽离至 `packages/ui`**）；用 lint `no-restricted-imports` / `check:boundaries` 校验，确保每个 `modules/*` 可独立编译、独立通过 Admin 热替换升级。

依赖：`vue`、`vue-router`、`pinia`、`@module-federation/vite`、`@module-federation/runtime`、`msw`（开发依赖，均需加入 catalog）。

### 5.4 `internal/vite-config`（`@eap/vite-config`）

参照 vben 的组织（`config/{application,library,common,index}.ts`、`plugins/*`、`options.ts`、`typing.ts`、`utils/env.ts`），按本仓库的 Vite+ 工具链调整，并把 **MPA 多入口**作为 application 的一等能力。

```text
internal/vite-config/
├── package.json              # @eap/vite-config；exports 直接指向 src/index.ts（与 @eap/dsh-pack 一致，无需 stub 构建）
├── tsconfig.json
└── src/
    ├── index.ts              # export * from config / options / plugins；export type * from typing
    ├── typing.ts             # DefineApplicationOptions / DefineLibraryOptions / ApplicationOptions …
    ├── config/
    │   ├── index.ts          # defineConfig(userConfig, type = "auto")：项目根（vite.root 或 cwd）有 index.html → application，否则 library
    │   ├── common.ts         # vue()、resolve.dedupe(vue 全家)
    │   ├── application.ts    # 应用：env 转换、单入口或 pages 多入口（MPA）
    │   └── library.ts        # 包级配置：jsdom 测试、coverage
    ├── utils/
    │   ├── env.ts            # loadApplicationEnv：VITE_BASE / VITE_PORT / VITE_DEV_HOST / VITE_PROXY（JSON → server.proxy），非法值直接报错
    │   └── pages.ts          # 多入口：按 glob 收集 HTML → build.rolldownOptions.input（如 index.html / login.html）
    └── plugins/              # P2 起按消费者加入
        ├── index.ts          # loadApplicationPlugins / loadLibraryPlugins（条件插件 ConditionPlugin）
        ├── app-loading/      # 首屏 loading 注入（参考 vben inject-app-loading），可按入口开关
        ├── inject-metadata.ts# 版本、构建时间注入
        ├── html-inject.ts    # 对指定入口 HTML 注入片段（替代 ta404 multipleService.config）
        ├── print.ts          # dev 启动后打印每个入口的地址
        └── visualizer.ts     # 可选：包体分析
```

入口之间“不得交叉 import”（shell、login、各业务域）不由 vite-config 检查：构建插件只能看到已经发生的依赖，报错太晚。它由 lint 的 `no-restricted-imports` / 后续 `check:boundaries` 在源码层拦截（见 5.3）。

**使用示例**

```ts
// portals/portal/vite.config.ts
import { definePortalConfig } from "@eap/vite-config";

export default definePortalConfig(async () => ({
  application: {
    // 收集基座 index.html 与独立登录页 src/login/index.html（输出与访问路径为 /login.html）
    pages: {
      index: "index.html",
      login: "src/login/index.html",
    },
  },
  federation: {
    name: "eap_portal",
    shared: ["vue", "vue-router", "pinia", "@eap/ui", "@eap/theme", "@eap/stores"],
  },
  vite: {
    build: { assetsDir: "portal-assets" },
  },
}));
```

代理、端口、base 走 `.env*`：`VITE_PROXY={"/api/eap":"http://127.0.0.1:8080"}` 生成 `{ target, changeOrigin: true, ws: true }`；`VITE_PORT` 非整数、`VITE_PROXY` 不是 JSON 对象时直接报错，不静默忽略。

```ts
// packages/layout/vite.config.ts（已落地：替换原先手写的 vue + jsdom + coverage）
import { defineLibraryConfig } from "@eap/vite-config";

export default defineLibraryConfig(() => ({
  vite: { test: { setupFiles: ["./src/__tests__/setup.ts"] } },
}));
```

多入口不需要 `vite-plugin-virtual-html` 这类虚拟 HTML 插件：HTML 文件真实存在于项目目录中，Vite 开发期原生按路径托管，构建期只需把它们写进 `build.rolldownOptions.input`（Vite+ 8.4 中 `rollupOptions` 已标记弃用），Rolldown 会按入口间的公共依赖生成共享 chunk。

**与 vben 的差异**

| 点 | vben | 本仓库 |
| --- | --- | --- |
| `defineConfig` / `mergeConfig` / `loadEnv` 来源 | `vite` | `vite-plus`（其类型入口 `export * from "vite"`，可直接取 `mergeConfig`、`loadEnv`），返回值保留 `test`、`pack`、`run`、`fmt`、`lint` 等 Vite+ 字段 |
| 应用形态 | 单入口 SPA | 单入口或 MPA 多入口（`application.pages`） |
| 包产物 | `tsdown` stub 到 `dist` | 与 `@eap/dsh-pack` 一致，直接导出 TS 源码 |
| 合并顺序 | `common` → `application` → 用户 `vite` | 相同；用户配置最后合并 |
| Mock | nitro mock 插件 | MSW（与第 8 节决策一致，也对应 [target-architecture](target-architecture.md) §5.1 的 `dev:ui`），不引入 nitro |
| PWA / importmap / archiver | 内置 | 首版不做，需要时按条件插件加入 |

**适用边界（必须遵守）**

- `@eap/vite-config` 只服务 `portals/*`、`modules/*` 和 `packages/*`。
- `apps/web`（DSH 工作台）与 `dsh-packages/**` **绝对不用**它，也**不接入** `@module-federation/vite`：其 Host 桥接、`rejectStandaloneServe`、Vue 共享身份、vendor 分包都是工作台契约，继续留在自身 `vite.config.ts` 与 `@eap/dsh-pack`。

### 5.5 `packages/` 处置

| 包 | 处置 |
| --- | --- |
| `@eap/ui`、`@eap/theme`、`@eap/utils` | 保留，由 shell、登录页和各业务域消费 |
| `@eap/layout` | `AppShell` 用于 shell；补标签栏、菜单区布局；另提供业务域页面骨架（`PageHeader` 等已有）。IframeHost 首版不放这里 |
| `@eap/stores` | 基座与同栈 `modules/*` **共享同一 Pinia 单例**（用户、菜单、标签、偏好）；仅外部受控 `iframe` 不共享 store；**不放任何 DSH Session/Workspace 状态** |
| `@eap/preferences` | 主题/语言持久化；同栈 `modules/*` 共享基座单例实时响应，仅外部受控 `iframe` 通过 `app-bridge` 接收变化 |
| `@eap/transport`、`@eap/api-client` | 保持“浏览器 ↔ 控制面”职责，不直连 DSH 引擎；控制面落地前由 MSW 提供同形接口（第 8 节） |
| `@eap/app-bridge`（新） | 4.5 的协议、宿主端与子应用端实现、zod schema（仅用于外部受控 `iframe` 应用） |
| `@eap/access`（新） | `AppManifest`、`MenuItem` 类型，权限过滤，菜单 ↔ `appId + path` 解析，**统一定义 `RemoteModuleEntry` TypeScript 契约**（`dts: false` 下由基座与 `modules/*/src/entry.ts` 共同实现，交由 `vue-tsc -b` 静态校验） |

### 5.6 workspace 与根脚本

- `pnpm-workspace.yaml` 与根 `package.json` 的 `workspaces` 新增 `portals/*`、`modules/*`；P4 增加 `dsh-packages/apps/*` 与 `!dsh-packages/apps/desktop-host`，移除 `!apps/desktop-host`。
- catalog 增加 `vue-router`、`msw`、`@module-federation/vite`、`@module-federation/runtime`：P2 随 `portals/portal` 与 `modules/*` 一起加入。
- 根 `package.json` 新增脚本（名称可再议）：

| 脚本 | 内容 |
| --- | --- |
| `dev` | 保持一条命令：受管 Host + 工作台 watcher（现有 `dsh-pack dev`）+ 基座及模块 dev server（并行，沿用 `dsh-overrides run-parallel`） |
| `dev:portal` | 已实现：并行启动 `portals/portal` 与 `modules/{console,admin,workspace,website}` |
| `dev:ui` | 待接入：基座 + 模块 + MSW，不起 Host；工作台标签显示“Host 未启动” |
| `build:portal` | 已实现：`vp run --filter "./portals/*" --filter "./modules/*" build`（独立于 DSH 构建） |

---

## 6. 实施阶段与验收

每个阶段单独记录 passed / failed / skipped / unverified，不拿局部构建冒充产品完成。

| 阶段 | 内容 | 退出条件 |
| --- | --- | --- |
| P1 构建基础 | `internal/vite-config` + 单测（环境变量解析、auto 判定、合并顺序、MPA 入口收集）；`packages/layout`、`packages/ui` 切换到 library 配置 | `vp run check:fast` 通过；两个包原有单测不减少且通过 |
| P2 基座与 MF 模块 MVP（含前置 PoC-1/2） | `internal/vite-config` 补齐 `definePortalConfig` / `defineModuleConfig`；扩展 `@eap/access`（`remote-mf` 与 `RemoteModuleEntry` 契约）；更新 `oxlint` 对 `portals/*`、`modules/*` 放行 `@eap/vite-config`；落地 `portals/portal`（MF Host + `login.html`）、`modules/{admin,console,workspace}`（MF Remote）及 MSW 模块清单；删除 `apps/{console,prototype}` 占位；**并行验证 PoC-MF（含 `@eap/ui` / `vue-router` / `pinia` 在 MF dev 模式下的 HMR）及 PoC-1/2（工作台隐藏节流与反代）** | 单测：`@eap/access` `remote-mf` 清单解析；`vue-tsc -b` 通过 `RemoteModuleEntry` 契约校验；E2E：未登录只加载 `login.html`（或匿名访问 `/` 仅加载 `website`）、登录后基座动态拉取并挂载 `admin`/`console`/`workspace`、`@eap/ui`（`reka-ui` 弹层 / `vxe-table` 样式）全屏无裁切且 dev HMR 稳定、Admin 切换模块版本 URL 后基座无需重编即可生效；产出 PoC-MF 与 PoC-1/2 结论 |
| P3 嵌入工作台与介绍门户 | 落地 `modules/website` 介绍门户；工作台按 PoC-2 结论落地生产同源/同站反代；打通 `modules/workspace` 原型 → `workbench` 只读深链；`dev` 一条命令拉起 Host + 工作台 + 基座 | 真实 Host E2E：iframe 内发送消息、审批、取消、切走标签后重连/流不中断、`failed to import = 0`、`PAGE_ERRORS []`；`modules/website` 可独立打包并热替换；工作台原有 E2E 不受影响 |
| P4 目录收敛与边界校验 | `apps/{web,desktop,desktop-host}` → `dsh-packages/apps/`；修正所有路径引用与文档；补齐 `check:boundaries`（禁止 `portals/*` 与 `modules/*` 交叉源码 import，**禁止 `modules/*` 直接依赖绑定 DSH 运行时的包**，禁止 `dsh-packages/` 引入 MF） | 全量 `vp run build`、`check:fast`、边界校验、工作台 E2E 与桌面打包测试（`pack-local-packages.spec.ts` 等）通过 |
| P5 桌面集成 | D1（门户独立视图、工作台菜单项聚焦主窗口）→ D2 PoC（4.8） | D1：桌面启动链路与 `dshDesktopBoot` 不受影响、门户视图可开关；D2：PoC 报告 + 更新流程回归 |
| P6 接入控制面 | 前期接 Python 控制面，后期切换 **Spring Boot 4 + JDK 25** 控制面；MSW handler 逐个替换为 `/api/eap/*` `@eap/transport` / `@eap/api-client` 调用 | 菜单、权限与模块版本注册表来自控制面；后端切换前端零修改；MSW 仅保留给 `dev:ui` 与测试 |

**P2 建议落地顺序**：
1. **收口准备**：（文档 §3.3、§5.5 已清理）在 `@eap/access` 补充 `RemoteModuleEntry` 接口与 `remote-mf` 注册表类型及单测。
2. **基建扩展**：扩展 `internal/vite-config`（新增 `definePortalConfig` / `defineModuleConfig`，内置 `dts: false` 与 Remote 占位 `index.html` 约定），同步更新 `pnpm-workspace.yaml`、根 `package.json` `workspaces` 与 `oxlint` 放行范围（加入 `portals/*`、`modules/*`）。
3. **最小骨架与三项核心验证**：搭建 `portals/portal` + `modules/console` 最小骨架，优先跑通 `@eap/ui` + `pinia` 的 MF Dev HMR，并并行完成 **PoC-1（工作台隐藏节流）** 与 **PoC-2（`/workbench/` 反代 vs 同站子域名）**，确认无误后再全面铺开 `admin`、`workspace`、`website` 页面开发。

**进展（2026-12-21 – 2026-12-24）**

- **P1（2026-12-21）**：`@eap/vite-config`（13 个单测）；`packages/layout`、`packages/ui` 改用 `defineLibraryConfig`，单测 11 / 134 与切换前一致；`vp run check:fast` passed。
- **P2 前置纯 TS 包与 MF 骨架（2026-12-21 – 2026-12-23）**：`@eap/app-bridge`（20 个单测）与 `@eap/access`（34 个单测，含 `remote-mf` 与 `RemoteModuleEntry` 契约）；`@eap/vite-config` 落地 `definePortalConfig` / `defineModuleConfig` 与 `html-alias` 插件。
- **P2 基础界面与基座能力落地（2026-12-24）**：
  - `@eap/vite-config` 收口 `EAP_SHARED_PACKAGES` 共享单例（`vue`、`vue-router`、`pinia`、`@eap/{ui,layout,theme,preferences,stores,access}`）；
  - `portals/portal` 完成 `App.vue`（`/` 介绍门户顶栏 + `/app/*` `AppShell` 工作区/控制台双空间菜单、多标签、主题切换）、`src/login/`、`IframeHost.vue`（采用 `visibility:hidden` + 移出视口与错误重载）以及 `remote-loader.ts`（`module:<appId>` 父路由、`unloadModule` / `reloadModule` 与 `force: true` 重注册）；
  - `modules/{website,admin,console,workspace}` 四个 MF Remote 基础页面全部就位（含 `ConsoleUsers.vue`、`AdminModules.vue`、`WorkspaceChat.vue`、`PrototypeStudio.vue`、`WebsiteHome.vue`）；
  - 根 `package.json` 新增 `dev:portal` 与 `build:portal`；
  - 本轮实测：`vp run build:portal`（5/5 构建成功）、`portals/portal` 单测（`remote-loader.spec.ts` 3/3）、`packages/access` 单测（`access.spec.ts` 34/34）、`verify:overrides` / `check:code`（956 文件格式化、513 文件 0 error）/ `typecheck` passed；`tarballs:check` 失败（`pnpm-workspace.yaml` overrides 需执行 `vp run tarballs:sync` 同步）。
  - 待完成（P2 余项）：接入 MSW（`/api/eap/portal/modules`）与 `admin` 模块版本热切换联调、`/app/*` 未登录重定向 `/login.html` 守卫、移除 `apps/{console,prototype}` 占位、以及 Playwright E2E（含 `@eap/ui` MF dev HMR 实测）。

完成后同步更新 `AGENTS.md`（“范围与唯一生产路径”增加门户层）、[architecture.md](architecture.md)（三层职责表新增门户与 `@eap/vite-config`）、[development.md](development.md)（新命令）和 [target-architecture.md](target-architecture.md) §3.1 目录树与 §8.4。另外 `.cursor/rules/frontend-ui-placement.mdc` 引用的 `docs/decisions/frontend-ui-shared-module-boundaries.md` 在仓库中不存在，需要补写或改掉引用。

---

## 7. 风险与待验证项

| 编号 | 项目 | 当前状态 | 验证方式 |
| --- | --- | --- | --- |
| PoC-1 | 隐藏 iframe 中工作台的 WebSocket 心跳、流式渲染、计时器是否被节流 | **短期切屏 passed（2026-12-23）；10 分钟长时待测** | 真实 DSH Host iframe 实测 2s 内 `display:none` 与 `visibility:hidden` 定时器均稳定触发（10/10 ticks）；`IframeHost` 优先采用 `visibility:hidden` + 移出视口以规避潜在渲染节流，P3 补测 10 分钟长连接 |
| PoC-2 | 同源反代 `/workbench/` + 根路径 `/api`、`/plugins`、`/connect` 能否完整启动工作台，还是需改用**同站不同子域名** | **已裁决（2026-12-23）：优先同站不同子域名** | 真实 DSH Host 实测：同站不同端口（模拟**同站子域名** `workbench.xxx`）`__DSH_BOOT__` 为 `true`、`bodyLen: 204219` 完整渲染且 `errors: []`；而 `/workbench/` 子路径反代仅停留在 `bodyLen: 754` 未能完整挂载。结论：生产推荐**同站不同子域名**（开发期 `VITE_WORKBENCH_URL` 直连） |
| PoC-3 | 工作台在 iframe 内的剪贴板、麦克风（语音输入实验插件）、全屏、`window.open` | unverified | 配置 `allow` 后逐项手测 + E2E |
| PoC-4 | 快捷键：焦点在 iframe 内时 shell 快捷键失效，反之亦然 | 已知限制 | shell 快捷键只在 shell 焦点生效；必要时业务域经 bridge 转发 |
| PoC-5 | `iframe` 弹层只能覆盖内容区（仅影响 DSH 工作台与外部 `iframe` 应用；同栈 `modules/*` 不受影响） | 已知限制 | 外部受控 `iframe` 必要时走 `@eap/app-bridge` 的 `confirm`；工作台保持零改动，必要时评估 wujie 作为后续增强 |
| PoC-6 | 多 MF 模块动态加载 + 工作台 `iframe` 保活后的内存、chunk 复用与首屏指标 | 待测 | 监控 `shared` 单例命中率与内存曲线；工作台保活上限与指标记录 |
| PoC-7 | 桌面端工作台脱离主 frame 后的启动链路 | unverified | 4.8 D1/D2 PoC |
| PoC-MF | `@module-federation/vite` + `@module-federation/runtime` 在 **Vite 8 / Rolldown** 下动态注册 Remote、共享单例、CSS 注入与热切换版本兼容性 | **最小原型 passed（2026-12-23）；复杂共享包 + Dev HMR 待 P2 实测** | `J:\Code\mf-vite` 已验证 `vp build` 与 Edge 热切换 `vue` 单例（`dts: false` + 占位 `index.html`）；**P2 需在 `portals/portal` + `modules/console` 中补验 `@eap/ui`（`reka-ui`/`vxe-table` 样式）+ `vue-router` + `pinia` 在 MF dev 模式下的 HMR** |

---

## 8. 决策记录（2026-12-21）

| 决策 | 结论 | 对方案的影响 |
| --- | --- | --- |
| 自有模块的挂载与基座技术 | **同栈模块走 `@module-federation/vite`（`portals/` + `modules/`），DSH/外部应用走 `iframe`**（2026-12-23 修订） | 解决全量 iframe 的弹层裁切、内存倍增与 Axure 式原型器共享 `@eap/ui` 诉求，并支持 Admin 动态替换/升级业务模块而无需重发基座；DSH 保持 `iframe` 零改动 |
| 是否迁移 `apps/web`、`apps/desktop` 到 `dsh-packages/apps/` | **门户跑通后（P4）迁移** | 面向完整 EAP 规划，DSH 自由界面后续可能不直接使用（仅按需复用部分界面模块）；P1–P3 不动这两个目录，P4 一次性迁入 `dsh-packages/apps/`，保持 `apps/`、`portals/`、`modules/` 边界清晰 |
| 桌面端形态 | **先 D1（工作台主窗口 + 门户独立视图），再 D2** | P5 先做 D1；注册表需支持按运行环境替换工作台的挂载方式；长期与 [target-architecture](target-architecture.md) §4.5 Local Host 协同 |
| 门户 API 与后端演进 | **先静态清单 + MSW，控制面经 `/api/eap/*` 接 Python MVP → Spring Boot 4 / JDK 25** | P2 引入 MSW；P6 逐个替换为真实接口；前端通过 OpenAPI 契约（`@eap/api-client`）与 `/api/eap/*` 解耦后端语言切换 |
