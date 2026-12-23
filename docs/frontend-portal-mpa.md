# 自有工具前端门户方案：MPA 门户 + 业务域 iframe

> 状态：**方案已定稿、未实施**（决策见第 8 节，2026-12-21 确认）。本文不改变 [架构](architecture.md) 中“DSH 工作台唯一生产路径”的约束，只在其外层补一层自有工具门户。
> 依据：当前 `frontend/` 源码（main 工作区）、参考工程 `I:\yinhai\demo1.5.2`（ta404 1.5.2 类 MPA）、[vue-vben-admin `internal/vite-config`](https://github.com/vbenjs/vue-vben-admin/tree/main/internal/vite-config)（main 分支）、[《探索微前端架构》读书笔记](https://justin3go.com/notes/%E5%BE%AE%E5%89%8D%E7%AB%AF%E8%AE%BE%E8%AE%A1%E4%B8%8E%E5%AE%9E%E7%8E%B0/04%E6%8E%A2%E7%B4%A2%E5%BE%AE%E5%89%8D%E7%AB%AF%E6%9E%B6%E6%9E%84)（《微前端设计与实现》第 4 章）。

---

## 0. 结论摘要

1. **现状**：`frontend/apps/` 里真正可运行的只有 `web`（包名 `@deepseek-ai/dsh-web-frontend`，DSH 工作台壳）和 `desktop`（`@deepseek-ai/dsh-desktop`，DSH Electron 壳）。两者都是 **DSH 的入口**，不是“自有工具”的入口；`console`、`prototype` 只有两行占位代码；`packages/@eap/*`（ui、layout、stores、theme、preferences 等）没有任何真实应用消费。
2. **方案**：门户 `apps/portal` 做成 **MPA**，采用**纵向拆分**：
   - `index.html` 是常驻的 App shell（菜单、多标签、iframe 容器），`login.html` 是独立的登录入口；
   - **每个业务域一个 HTML 入口**，在 shell 里以 iframe 加载，业务域内部用 SPA 路由；
   - **所有业务页面都走 iframe**，shell 不直接渲染业务页面；
   - DSH 工作台和需要独立发布的工具（如 `apps/prototype`）作为独立应用，同样以 iframe 挂进 shell。DSH 工作台不改源码。
3. **不引入** qiankun / micro-app 这类 JS 沙箱微前端或 Module Federation：DSH 工作台依赖 Host 注入的 `__DSH_BOOT__`、自己的 Vue 共享模块身份（`PLATFORM_MODULES` + `resolve.dedupe`）和动态 ESM 插件加载器；qiankun 3 虽已支持原生 ESM 沙箱，但要求子应用导出生命周期，进沙箱或共享依赖都要改官方入口，违反“官方 Core / Host 尽量原样”。iframe 是唯一零改动的隔离边界。wujie（同样基于 iframe）可作为后续体验增强的候选。
4. **工程整改**：仿照 vben 新增 `internal/vite-config`（`@eap/vite-config`），核心能力是**多 HTML 入口的 MPA 构建**；DSH 工作台和 DSH 客户端插件继续用 `@eap/dsh-pack`，两套构建边界不混用。`apps/web`、`apps/desktop`、`apps/desktop-host` 在门户跑通后（P4）迁到 `dsh-packages/apps/`，让 `apps/` 只放自有应用。
5. **桌面与数据**：桌面先 D1（工作台仍是主窗口，门户独立视图），再 D2；门户数据先用静态菜单 + MSW，控制面落地后接 `@eap/transport`。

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
| B. MPA 门户 + iframe（**采用**） | 浏览器 iframe（独立 JS 全局、CSS、Vue 实例） | **零改动**：iframe 指向 Host 提供的工作台页面即可 | 中：弹层被限制在内容区、每个 iframe 重复执行运行时 | 内存、URL 同步、跨 frame 通信需要自建协议 |
| C. JS 沙箱微前端（qiankun 3 / micro-app 默认模式） | 同一 document 内的 JS 沙箱 + 样式隔离 | **高**：qiankun 3 已有原生 ESM 沙箱，但子应用必须导出生命周期（工作台入口 `AppWebEntry.run()` 没有），并依赖 Host 注入的启动清单；模块重写能否覆盖工作台运行时 `import()` 的插件 bundle 未知 | 好 | 需改造工作台入口，违反“官方链路原样”；另有 Firefox 不支持、开发期无 HMR 等限制 |
| D. iframe 型微前端（wujie） | JS 在 iframe 执行，DOM 渲染到主文档 WebComponent（代理 `document` 查询与 `body.appendChild`） | 中：理论上可承载，但工作台的启动清单注入、全局事件和 dockkit portal 是否兼容需要 PoC | 好（弹层天然可覆盖、`alive` 保活） | 新增框架依赖；`alive` 模式下无法通过 `startApp` 切换子应用路由，多菜单指向同一应用时官方建议单例模式 |
| E. Module Federation | 无隔离，运行时共享依赖 | **高**：与 `PLATFORM_MODULES` 共享模块身份和 S2 tarball 的版本锁冲突 | 好 | 版本耦合最强，升级上游时风险最大 |

> 说明：qiankun 与 wujie 的行为已用 Context7 核对官方文档（qiankun `next` 分支：`docs/concepts/esm-sandbox.md`、`docs/guide/browser-support.md`；wujie `docs/guide/index.md`、`docs/api/preloadApp.md`）。qiankun 3 的 ESM 沙箱依赖动态注入多个 import map，Firefox 默认不支持，且不提供回退；Vite 开发期不提供应用内 HMR；模块顶层注入的 CSS 在卸载重挂后可能丢失。Module Federation 未核对，落地前仍需 PoC。

**判断**：决定性因素是 DSH 工作台。它是一个“自带运行时的完整应用”，最安全的集成边界就是浏览器原生的 iframe。既然工作台必须走 iframe，自有业务页面也统一走 iframe，shell 只保留一种挂载方式，菜单模型、生命周期和通信协议都只有一套。

### 3.2 拆分方式：纵向拆分

参考《微前端设计与实现》第 4 章的决策框架，先在“纵向拆分”和“横向拆分”之间选：

| | 纵向拆分（采用） | 横向拆分 |
| --- | --- | --- |
| 组合方式 | App shell 一次加载一个微前端（一个视图对应一个业务域） | 同一视图由多个团队的微前端拼接 |
| 适用 | 团队熟悉 SPA、需要一致的 UI/UX、首次做微前端 | 子业务在多视图复用、强 SEO、几十人以上协作、多租户定制 |
| 本项目 | 自用工具、团队小、一个标签页就是一个业务域 | 不需要 |

从书中吸收、并写进本方案的规则：

- **App shell 常驻、职责最小**：只负责初始用户状态、全局配置、按路由加载/卸载业务域、错误兜底与可观测性；用 HTML 文件作为业务域入口（比只用 JS 入口更快出首屏）。
- **App shell 不是交互层**：不能让业务域在会话期间持续通过 shell 互相通信，否则 shell 与所有业务域逻辑耦合，形成“分布式单体”（改 shell 就要重测、重部署所有业务域）。bridge 只用于初始化、导航、会话与偏好这类少量的特殊情况（见 4.4）。
- **按业务意图拆分**：例如“认证”和“注册”服务不同用户意图，可以拆成两个业务域，用户不会下载用不到的代码。登录因此独立为 `login.html`，未登录用户不加载 shell 和任何业务域。
- **iframe 适用于企业内部、B2B、桌面类应用**；iframe 之间的交互要尽量少，需要共享大量信息的两个视图不应拆进两个 iframe；共享数据尽量存放在 shell 一侧（同源 Cookie / Web Storage）。
- **不在纵向拆分里混用多个前端框架**：所有业务域统一 Vue 3 + `@eap/ui`。

一处有意的偏离：书中建议 shell 尽量用原生 JS、不绑定框架。本方案的 shell 仍用 Vue，以便复用 `@eap/ui` / `@eap/layout` 的菜单与标签组件；为此约束 shell 只依赖 UI 基础包，不依赖任何业务域代码。

### 3.3 ta404 demo（`I:\yinhai\demo1.5.2`）的机制与取舍

**它怎么做的**

- `index.html` 是门户壳（`@yh/cli-pages-index`），其余每个模块一个 HTML（`sysmg.html`、`orguser.html`……），模块以 workspace 包 `pages/*`（`@yh/cli-pages-*`）组织。
- 菜单 `url` 形如 `sysmg.html#/dictionary-manager`，`menuUtils.js` 把它拆成 `module` + `part`，按 `module` 缓存一个 iframe：切换标签只 `display:none/block`，关闭标签时删除 iframe（`iframeList.vue`）。
- 子页通过 `top.indexTool.openTabMenu / closeTabMenu / reload / gotoLogin` 直接调用门户对象（`js/tools.js`），门户通过 `window.sendMessage(module, 'window_refresh')` 通知子页。
- 构建：开发期一个 Vite 服务器 + `vite-plugin-virtual-html` 托管所有 HTML；生产可用 `build-vite/build-mpa.ts` 逐页单独构建，每页 `assetsDir = assets-{page}`。
- `viteCommonConfig.ts` 集中配置别名、HTML 标题、需要构建的页面；`multipleService.config.ts` 向指定 HTML 注入脚本。

**沿用**

- MPA 形态：shell + 登录页 + 每个模块一个 HTML，全部业务页面在 iframe 中打开。
- 标签保活、关闭即释放内存。
- 菜单数据驱动挂载，新增模块只需登记。
- 集中式构建配置（对应本文的 `@eap/vite-config`）。

**改进**

| ta404 做法 | 问题 | 本方案 |
| --- | --- | --- |
| `top.indexTool.xxx()` 直接访问父窗口对象 | 只能同源；无类型、无版本；子页与门户实现强耦合 | `@eap/app-bridge`：`postMessage` + 版本化信封 + origin 校验，消息种类受限 |
| 菜单 `url` 字符串拼 `xxx.html#/route` | 难做权限、深链和 URL 同步 | 结构化 `appId + path` |
| 模块粒度偏细（系统管理、组织、日志、消息……各一个 HTML） | 每个 iframe 都重复执行 Vue + 组件库，开得越多内存越高 | 按**业务域**拆（见 4.3 粒度规则），域内多个页面走 SPA 路由 |
| `pages.json` 组件覆盖机制 | 为“框架产品 + 项目二开”设计，本仓库自持源码无需此层 | 不引入 |
| 逐页串行 `vite build`，每页独立 `assets-{page}` | 构建慢，vendor 每页重复一份，浏览器缓存无法跨页复用 | **一次多入口构建**：Rollup 自动把 Vue、`@eap/ui` 等抽成共享 chunk，各 iframe 命中同一份 HTTP 缓存 |

---

## 4. 架构设计

### 4.1 总体

```mermaid
flowchart LR
  subgraph Browser["浏览器 / 桌面窗口"]
    L["login.html<br/>登录入口"]
    subgraph Shell["index.html：App shell（常驻）"]
      M[菜单 / 多标签 / 偏好]
      F[IframeHost 保活池]
    end
    F --> D1["iframe: domains/console/<br/>业务域入口"]
    F --> D2["iframe: domains/&lt;其他业务域&gt;/"]
    F --> P["iframe: apps/prototype<br/>独立应用"]
    F --> W["iframe: DSH 工作台<br/>@deepseek-ai/dsh-web-frontend"]
    F --> X["iframe: 外部工具 / 旧系统"]
  end
  L -- 登录成功跳转 --> Shell
  Shell <-- "@eap/app-bridge<br/>（初始化 / 导航 / 会话 / 偏好）" --> D1
  Shell <-- "@eap/app-bridge" --> P
  W -- "/api /api/remote.mux /plugins /connect" --> H[官方 DSH Host]
  D1 -- "REST / SSE" --> G[控制面网关<br/>target-architecture L3]
  L -- "REST" --> G
```

- **App shell** 拥有：菜单/权限过滤、标签、主题与语言偏好、应用注册表、iframe 生命周期、会话过期处理。不渲染任何业务页面。
- **业务域入口 / 独立应用** 拥有：自己的路由、页面和业务状态；可以脱离 shell 单独打开（开发调试用）。
- **DSH 工作台** 拥有：Session、Workspace、RPC、插件全部状态；shell 只控制它的 iframe 何时创建、显示、隐藏，**不与它交换业务状态**。工作台 `bridge: false`，不修改官方代码。

### 4.2 应用注册表与菜单模型

```ts
type AppMount =
  /** iframe：业务域入口、独立应用、DSH 工作台、外部页面 */
  | {
      kind: "iframe";
      entry: string; // 如 "/domains/console/"；工作台等按环境变量解析，见 4.6
      keepAlive?: boolean; // 隐藏而不销毁
      singleton?: boolean; // 全局唯一实例（工作台必须 true，避免多条 Host 连接）
      bridge?: boolean; // 是否期望 app-bridge 握手（自有业务域 true，工作台/外部页面 false）
      allow?: string; // iframe allow，例如 "clipboard-read; clipboard-write; microphone"
      sandbox?: string; // 仅对不可信外部页面设置
    }
  /** 外链：新窗口或弹窗 */
  | { kind: "link"; href: string; target?: "_blank" | "popup" };

interface AppManifest {
  id: string;
  title: string;
  icon?: string;
  /** 来源：门户内业务域入口 / 独立 apps/* / DSH / 外部 */
  source: "domain" | "app" | "dsh" | "external";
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

shell URL：`/app/:appId/:path(.*)*`。`IframeHost` 按 `appId` 找到（或创建）iframe，把 `path` 作为业务域内的 hash 路由传入，例如 `/app/console/users/list` → iframe `src = /domains/console/#/users/list`。业务域内部统一用 hash 路由，静态服务器不需要为每个业务域配置 fallback。

### 4.3 业务域粒度规则

一个业务域 = 一个 HTML 入口 = 一个 iframe。

| 情况 | 处理 |
| --- | --- |
| 同一类用户、同一业务目标、页面之间频繁跳转或共享数据 | 放在同一业务域，用域内路由 |
| 面向不同用户群或权限边界（如登录 vs 管理） | 拆成不同业务域 |
| 依赖明显更重（画布、编辑器、图表大屏），或需要独立发布节奏 | 拆成独立业务域；需要独立部署时升级为独立 `apps/*` |
| 两个视图需要共享大量实时状态 | **不要拆**进两个 iframe；合并为一个业务域 |
| 只是菜单分组不同 | 不构成拆分理由；菜单分组与业务域无需一一对应，多个菜单项可指向同一业务域的不同 `path` |

默认起点：`console`（管理控制台）作为第一个业务域入口；`prototype`（原型画布）作为独立应用。

### 4.4 IframeHost（保活池）

- 以 `appId`（`singleton`）或 `appId + 实例键` 为 key 缓存 iframe；切换标签只切换可见性，关闭标签销毁 iframe。
- 设置保活上限（建议 5），超出时按 LRU 销毁非 `singleton` 的 iframe；工作台固定保活。全部业务页面都走 iframe 后，这个上限是内存的主要控制手段。
- **隐藏方式需要 PoC**：浏览器可能对 `display:none` 或后台 iframe 的计时器/渲染节流，工作台的 WebSocket 心跳和流式渲染可能受影响；必要时改用 `visibility:hidden` + 绝对定位移出视口。
- 业务域加载失败或握手超时，只在该标签显示错误页和“重新加载”，不影响 shell 和其他业务域。
- 组件放在 `apps/portal/src/shell/frame/`；出现第二个消费者再提取到 `packages/`（与现有“满足条件才提取包”的规则一致）。

### 4.5 `@eap/app-bridge` 通信协议

纯 TypeScript、无 Vue 依赖，shell 用 `createHostBridge()`，业务域用 `createChildBridge()`；业务域不在 iframe 中时（`window.parent === window`），`createChildBridge()` 退化为本地实现，便于单独开发。

```ts
interface BridgeEnvelope<T = unknown> {
  channel: "eap:app-bridge";
  v: 1;
  id: string; // 消息 ID
  replyTo?: string; // 回复时填请求的 id
  error?: string; // 请求失败时的回复
  appId: string;
  type: string; // 回复沿用请求的 type
  payload?: T;
}
```

消息种类是**封闭集合**，只覆盖 shell 职责，不承载业务数据：

| 方向 | 消息 | 用途 |
| --- | --- | --- |
| 子 → shell（请求） | `app:ready` | 握手；shell 的回复即初始上下文（主题、语言、非敏感用户信息），即原先设想的 `context:init`，不再单独推送，避免子应用监听晚于推送 |
| 子 → shell | `route:changed` | shell 用 `history.replaceState` 同步地址栏，支持深链 |
| 子 → shell | `tab:open` / `tab:close` / `tab:title` | 替代 ta404 的 `top.indexTool.openTabMenu` 等 |
| 子 → shell | `session:expired` | shell 统一跳 `login.html` |
| 子 → shell（请求） | `confirm` | 少数必须覆盖全屏的确认框交给 shell 渲染；回复 `{ confirmed }` |
| shell → 子 | `theme:changed` / `locale:changed` | 偏好同步（子应用经 `@eap/preferences` 应用） |
| shell → 子 | `route:navigate` / `app:refresh` | 菜单跳转、刷新当前业务域 |
| shell → 子 | `app:activated` / `app:deactivated` | 业务域可暂停轮询等 |

边界规则：

- **业务域之间不经 shell 转发业务数据**。跨业务域需要的数据通过后端 API 获取，或通过 `tab:open` 的 `path` / 查询参数传递标识（例如打开“用户详情”只传用户 ID）。新增消息类型需要更新本文，并说明为什么不能用 API 或 URL 解决。
- 只接受 `event.source === iframe.contentWindow` 且 `event.origin` 在注册表白名单内的消息；用 zod 校验 `payload`（`zod` 已在 catalog）。`postMessage` 的 targetOrigin 始终是登记的精确 origin，不允许 `"*"`；被丢弃的消息通过 `onDrop(reason)` 上报；请求默认 10 秒超时，`dispose()` 时拒绝所有未完成请求。
- 消息里**不传凭据或 token**；认证依赖同源 Cookie 或控制面会话。
- 请求带超时；未知 `type` 和不兼容 `v` 直接丢弃并记日志。

后续若确需工作台参与（例如 shell 展示“工作台有待审批”角标），应写一个 DSH **客户端插件**订阅官方 Store 再发 bridge 消息，放在 `dsh-packages/` 并遵守插件边界；不修改 Core / `client/web`。这一项不在首版范围。

### 4.6 会话、主题与语言

- **会话**：`login.html` 负责登录，成功后跳转 `index.html`；shell 启动时校验会话，失效则回到 `login.html`。业务域通过同源 Cookie 或控制面会话访问 API，会话数据存放在 shell 一侧，业务域不各自持久化 token。DSH Host 自有的 `/?token=` 交换流程保持不变，开发期 shell 打开工作台时在 `entry` 上带 token 参数，生产由网关处理，具体见 PoC-2。
- **主题/语言**：shell → 业务域经 bridge 同步。DSH 工作台使用自己的 `ui-theme` 与设置页，首版**不同步**，避免为门户改官方 UI；后续评估能否通过官方设置 API 对齐。

### 4.7 部署拓扑

生产推荐**同源**部署（由控制面网关或静态服务器反代）：

| 路径 | 指向 | 说明 |
| --- | --- | --- |
| `/`、`/index.html` | `apps/portal/dist/index.html` | App shell |
| `/app/*` | fallback 到 `apps/portal/dist/index.html` | shell 的 history 路由 |
| `/login.html` | `apps/portal/dist/login.html` | 登录入口 |
| `/domains/<id>/` | `apps/portal/dist/domains/<id>/index.html` | 业务域入口，域内 hash 路由，无需额外 fallback |
| `/portal-assets/*` | `apps/portal/dist/portal-assets/` | 各入口共享的 chunk 与静态资源 |
| `/apps/prototype/` | `apps/prototype/dist` | 独立应用，`base` 由 `VITE_BASE` 决定 |
| `/workbench/` | 反代到 DSH Host 的 `/` | Host 注入 `__DSH_BOOT__`；工作台构建是 `base: "./"`，资源会落在 `/workbench/assets/…` |
| `/api`、`/api/remote.mux`（WS）、`/plugins`、`/connect`、`/open-in-app` | DSH Host | 工作台以根路径绝对访问这些地址（见 `apps/web/vite.config.ts` 的 dev proxy），因此反代必须保留在根路径；控制面 API 使用独立前缀（如 `/api/eap`）避免冲突 |

上游 `packages/host/webserver/src` 中未发现 `X-Frame-Options` / `frame-ancestors`，也没有 base path 配置（本轮源码检索结果），所以工作台**可以被嵌入**，但**不能直接改挂在子路径**，只能靠上表的反代组合；能否跑通见 PoC-2。

开发期：门户一个 Vite dev server 同时托管 `index.html`、`login.html` 和全部 `domains/*/index.html`（Vite 原生支持多页面开发）；工作台不做子路径反代，`VITE_WORKBENCH_URL` 直接指向 `vp run dev` 启动的工作台地址（`localhost` 不同端口属于同站，Cookie 可用），避免工作台 HMR 经过二次代理。

### 4.8 桌面端（已定：先 D1，再 D2）

当前桌面主窗口的 `webPreferences` 没有开启 `nodeIntegrationInSubFrames`（`apps/desktop/src/main.ts` 约 298–305 行），preload 只在主 frame 暴露 `dshDesktopBoot`（`src/preload-app.ts`）。工作台的 `src/main.ts` 靠 `globalThis.dshDesktopBoot` 判断桌面启动，**放进 iframe 后桌面启动链路会断**。

| 选项 | 做法 | 结论 |
| --- | --- | --- |
| D1（第一步） | 主窗口仍是工作台；门户以独立窗口或 `WebContentsView` 打开，门户菜单中的“工作台”项聚焦主窗口而不是再开 iframe | **采用**：改动最小，不碰工作台启动链路 |
| D2（目标） | 主窗口加载门户；工作台作为 `WebContentsView` 叠放在内容区（桌面已在 `platform-view.ts` 使用 `WebContentsView`） | **随后推进**：体验统一，需要窗口布局改造与 PoC |
| D3 | 开启 `nodeIntegrationInSubFrames` 让 preload 进 iframe | **不采用**：preload 会进入所有子 frame，包括外部页面 |

D1 要求门户注册表能区分运行环境：桌面端把工作台的 `mount` 换成“聚焦宿主窗口”的动作，Web 端仍是 iframe。

---

## 5. 包与目录整改方案

### 5.1 目标目录

```text
frontend/
├── apps/                          # 只放自有应用（可独立构建/部署）
│   ├── portal/                    # 新：MPA 门户 @eap/portal（shell + login + 业务域入口）
│   └── prototype/                 # 改造为可运行的独立应用 @eap/prototype
├── dsh-packages/
│   ├── apps/                      # P4 迁入：DSH 宿主入口
│   │   ├── web/                   # @deepseek-ai/dsh-web-frontend（包名不变）
│   │   ├── desktop/               # @deepseek-ai/dsh-desktop（包名不变）
│   │   └── desktop-host/          # 仍排除出 workspace
│   ├── client/ … vue-ui/ …        # 不变
├── internal/
│   ├── vite-config/               # 新：@eap/vite-config（自有应用/库，MPA 多入口）
│   ├── dsh-pack/                  # 不变：DSH 工作台与客户端插件构建、Host 联调
│   ├── dsh-overrides/             # 不变
│   ├── lint-configs/              # 不变
│   ├── node-utils/                # 小幅扩展（readPackageJSON 等）
│   └── tsconfig/                  # 小幅扩展（web-app 预设可复用 vue-app.json）
└── packages/
    ├── app-bridge/                # 新：@eap/app-bridge
    ├── access/                    # 新：@eap/access（应用注册表/菜单/权限类型与过滤）
    ├── layout/ ui/ theme/ utils/ preferences/ stores/ transport/ api-client/   # 保留并开始被消费
```

### 5.2 `apps/` 逐项处置

| 现有 | 处置 | 时机 | 备注 |
| --- | --- | --- | --- |
| `apps/portal`（新） | MPA 门户，结构见 5.3 | P2 | — |
| `apps/console` | 并入门户，成为第一个业务域 `apps/portal/domains/console/`；迁移后删除占位包 `@eap/console` | P2 | 现有内容只有一行 `APP_ID`，没有可迁移代码 |
| `apps/prototype` | 补 `index.html`、`vite.config.ts`（`@eap/vite-config`）、`src/{main.ts,app.vue,router}`，接入 `createChildBridge`，作为独立应用挂进 shell | P2 | 原型画布依赖重、可能独立发布；若评估后与门户同发布，可降级为 `domains/prototype/`（参见 [target-architecture](target-architecture.md) §8.4） |
| `apps/web` | 保留包名，作为 shell 中的 `workbench`（`source: "dsh"`）；P4 迁到 `dsh-packages/apps/web` | P4 | 包名不能改：桌面端按 `node_modules/@deepseek-ai/dsh-web-frontend/dist` 取产物，workspace overrides 也按包名。当前约 61 个文件引用 `apps/web` 路径（含 `internal/dsh-pack/src/dev-web.ts`、`dev-desktop.ts`、`client-build-environment.ts`、`dev-web-host-plugin.mjs`、两个 lint 配置），迁移需一次性改完并跑全量验证 |
| `apps/desktop` | 保留；P4 迁到 `dsh-packages/apps/desktop`；桌面集成按 4.8 | P4 / P5 | 约 74 个文件引用 `apps/desktop` 路径 |
| `apps/desktop-host` | 随 desktop 迁移，继续排除出 workspace | P4 | 维持上游原样复用 |

**P4 为什么放在门户跑通之后**：迁目录只改善可读性，不产生功能；而它牵动 `dsh-pack` 联调脚本、lint 配置、桌面打包测试与大量文档路径。先让门户跑通，再一次性迁移，风险最低。

### 5.3 `apps/portal` 结构

```text
apps/portal/
├── index.html                    # App shell 入口 → /src/shell/main.ts
├── login.html                    # 登录入口 → /src/login/main.ts
├── domains/
│   └── console/
│       └── index.html            # 业务域入口 → /src/domains/console/main.ts
├── vite.config.ts                # defineConfig(async () => ({ application: { pages: … }, vite: {…} }))
├── .env / .env.development / .env.production   # VITE_APP_TITLE、VITE_BASE、VITE_PORT、VITE_WORKBENCH_URL …
├── src/
│   ├── shell/
│   │   ├── main.ts / app.vue
│   │   ├── router/               # /app/:appId/:path(.*)*、首页、无权限、404
│   │   ├── registry.ts           # AppManifest[]：业务域 / prototype / workbench / 外链
│   │   ├── menus/                # MenuItem 树（首版静态，见第 8 节）
│   │   ├── layouts/              # 基于 @eap/layout AppShell + 标签栏
│   │   └── frame/                # IframeHost、保活池、bridge 宿主
│   ├── login/
│   │   └── main.ts / app.vue     # 只依赖 @eap/ui、@eap/transport，不加载 shell 代码
│   ├── domains/
│   │   └── console/
│   │       ├── main.ts / app.vue # createChildBridge + 域内 hash 路由
│   │       ├── router/
│   │       └── views/
│   ├── mocks/                    # MSW handlers（菜单、用户、业务域接口）
│   └── locales/
└── tests/                        # 单测 + Playwright E2E
```

约束：`src/shell`、`src/login`、`src/domains/*` 之间**禁止互相 import**，只能依赖 `packages/*`；用 lint 规则或 `check:boundaries` 校验，避免多入口在源码层重新耦合成单体。

依赖：`vue`、`vue-router`（需加入 catalog，目前 catalog 中没有）、`pinia`（已有）、`msw`（开发依赖，需加入 catalog）、`@eap/{ui,layout,theme,preferences,stores,access,app-bridge,transport}`。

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
    │   └── pages.ts          # 多入口：按 glob 收集 HTML → build.rolldownOptions.input，key 保留目录（domains/console/index）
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
// apps/portal/vite.config.ts
import { defineConfig } from "@eap/vite-config";

export default defineConfig(async () => ({
  application: {
    // 收集 index.html、login.html 与 domains/*/index.html；产物保持相同目录结构
    pages: ["index.html", "login.html", "domains/*/index.html"],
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

- `@eap/vite-config` 只服务 `apps/{portal,prototype}` 和 `packages/*`。
- `apps/web`（DSH 工作台）**不用**它：其 Host 桥接、`rejectStandaloneServe`、Vue 共享身份、vendor 分包都是工作台契约，继续留在自身 `vite.config.ts` 与 `@eap/dsh-pack`。可选优化：把这些插件从 `apps/web/vite.config.ts` 提到 `@eap/dsh-pack/vite`，让配置变短，但行为不变。
- `dsh-packages/**` 客户端插件继续用 `@eap/dsh-pack/pack.client` 的 `clientBundle`。

### 5.5 `packages/` 处置

| 包 | 处置 |
| --- | --- |
| `@eap/ui`、`@eap/theme`、`@eap/utils` | 保留，由 shell、登录页和各业务域消费 |
| `@eap/layout` | `AppShell` 用于 shell；补标签栏、菜单区布局；另提供业务域页面骨架（`PageHeader` 等已有）。IframeHost 首版不放这里 |
| `@eap/stores` | shell 的用户、菜单、标签、偏好 Pinia store；业务域各自创建自己的 Pinia 实例，**不跨 iframe 共享 store**；**不放任何 DSH Session/Workspace 状态** |
| `@eap/preferences` | 主题/语言持久化；业务域通过 bridge 接收变化 |
| `@eap/transport`、`@eap/api-client` | 保持“浏览器 ↔ 控制面”职责，不直连 DSH 引擎；控制面落地前由 MSW 提供同形接口（第 8 节） |
| `@eap/app-bridge`（新） | 4.5 的协议、宿主端与子应用端实现、zod schema |
| `@eap/access`（新） | `AppManifest`、`MenuItem` 类型，权限过滤，菜单 ↔ `appId + path` 解析 |

### 5.6 workspace 与根脚本

- `pnpm-workspace.yaml` 的 `packages` 现在已经包含 `apps/*`、`internal/*`、`packages/*`，P1–P3 **无需改动**；P4 增加 `dsh-packages/apps/*` 与 `!dsh-packages/apps/desktop-host`，移除 `!apps/desktop-host`。
- catalog 增加 `vue-router`、`msw`：P2 随 `apps/portal` 一起加入，没有消费者前不加。
- 根 `package.json` 新增脚本（名称可再议）：

| 脚本 | 内容 |
| --- | --- |
| `dev` | 保持一条命令：受管 Host + 工作台 watcher（现有 `dsh-pack dev`）+ 门户 dev server（并行，沿用 `dsh-overrides run-parallel`） |
| `dev:portal` | 只起门户（shell + login + 全部业务域入口）与独立自有应用 |
| `dev:ui` | 门户 + MSW，不起 Host；工作台标签显示“Host 未启动” |
| `build:apps` | `vp run --filter "./apps/*" build`（不含 DSH 宿主） |

---

## 6. 实施阶段与验收

每个阶段单独记录 passed / failed / skipped / unverified，不拿局部构建冒充产品完成。

| 阶段 | 内容 | 退出条件 |
| --- | --- | --- |
| P1 构建基础 | `internal/vite-config` + 单测（环境变量解析、auto 判定、合并顺序、MPA 入口收集）；`packages/layout`、`packages/ui` 切换到 library 配置 | `vp run check:fast` 通过；两个包原有单测不减少且通过 |
| P2 门户 MVP | `apps/portal`（shell、`login.html`、`domains/console`）、`@eap/app-bridge`、`@eap/access`、MSW 静态菜单；`apps/prototype` 变为可运行独立应用；删除 `apps/console` 占位；`dev:portal`、`dev:ui` | 单测：bridge origin/source 拒绝、超时、版本不兼容丢弃、未登记消息类型丢弃；E2E：未登录只加载 `login.html`、登录后进 shell、菜单开标签、切换保持业务域状态、LRU 回收、关闭释放、深链恢复、业务域单独打开可用、业务域崩溃隔离；构建产物中 Vue / `@eap/ui` 只出现一份共享 chunk |
| P3 嵌入工作台 | 开发期 `VITE_WORKBENCH_URL` 直连；生产同源反代 PoC（PoC-1/2）；`dev` 一条命令拉起 Host + 工作台 + 门户 | 真实 Host E2E：iframe 内发送消息、审批、取消、切走标签后重连/流不中断、`failed to import = 0`、`PAGE_ERRORS []`；工作台原有 E2E 不受影响 |
| P4 目录收敛 | `apps/{web,desktop,desktop-host}` → `dsh-packages/apps/`；修正所有路径引用与文档 | 全量 `vp run build`、`check:fast`、工作台 E2E、桌面打包测试（`pack-local-packages.spec.ts` 等）通过 |
| P5 桌面集成 | D1（门户独立视图、工作台菜单项聚焦主窗口）→ D2 PoC（4.8） | D1：桌面启动链路与 `dshDesktopBoot` 不受影响、门户视图可开关；D2：PoC 报告 + 更新流程回归 |
| P6 接入控制面 | 控制面落地后，MSW handler 逐个替换为 `@eap/transport` / `@eap/api-client` 调用 | 菜单与权限来自控制面；MSW 仅保留给 `dev:ui` 与测试 |

**进展（2026-12-21，准备性工作，未接入任何运行路径）**

- P1 完成：`@eap/vite-config`（13 个单测）；`packages/layout`、`packages/ui` 改用 `defineLibraryConfig`，单测 11 / 134 与切换前一致；oxlint 仅对 `apps/*`、`packages/*` 的 `vite.config.ts` 放行 `@eap/vite-config`；`vp run check:fast` passed。
- P2 提前完成两个纯 TS 包：`@eap/app-bridge`（20 个单测：握手、请求回复、来源 / origin / appId / 版本 / 未知类型 / payload / 格式非法的丢弃、超时、独立运行、dispose）与 `@eap/access`（33 个单测：注册表校验、菜单权限过滤、菜单目标解析、shell 路径往返、iframe `src`）。尚无消费者，P2 的门户与 E2E 未开始。

完成后同步更新 `AGENTS.md`（“范围与唯一生产路径”增加门户层）、[architecture.md](architecture.md)（三层职责表新增门户与 `@eap/vite-config`）、[development.md](development.md)（新命令）和 [target-architecture.md](target-architecture.md) §3.1 目录树与 §8.4。另外 `.cursor/rules/frontend-ui-placement.mdc` 引用的 `docs/decisions/frontend-ui-shared-module-boundaries.md` 在仓库中不存在，需要补写或改掉引用。

---

## 7. 风险与待验证项

| 编号 | 项目 | 当前状态 | 验证方式 |
| --- | --- | --- | --- |
| PoC-1 | 隐藏 iframe 中工作台的 WebSocket 心跳、流式渲染、计时器是否被节流 | unverified | 切走标签 10 分钟后回切，检查连接与流；对比 `display:none` 与 `visibility:hidden` |
| PoC-2 | 同源反代 `/workbench/` + 根路径 `/api`、`/plugins`、`/connect` 能否完整启动工作台，token 交换的 Cookie 路径是否覆盖 | unverified（已确认上游 webserver 无 frame 拦截头、无 base path 配置） | 本地 Nginx/Caddy 或网关原型 + 真实 Host E2E |
| PoC-3 | 工作台在 iframe 内的剪贴板、麦克风（语音输入实验插件）、全屏、`window.open` | unverified | 配置 `allow` 后逐项手测 + E2E |
| PoC-4 | 快捷键：焦点在 iframe 内时 shell 快捷键失效，反之亦然 | 已知限制 | shell 快捷键只在 shell 焦点生效；必要时业务域经 bridge 转发 |
| PoC-5 | 弹层只能覆盖 iframe 内容区 | 已知限制 | 必须全屏遮罩的确认框走 bridge 的 `confirm`；评估 wujie 作为后续增强 |
| PoC-6 | 全部业务页面走 iframe 后，多个 iframe 重复执行 Vue 与组件库的内存/首屏 | 待测 | 共享 chunk 命中 HTTP 缓存 + 保活上限 + 指标记录；超标时调整业务域粒度或保活上限 |
| PoC-7 | 桌面端工作台脱离主 frame 后的启动链路 | unverified | 4.8 D1/D2 PoC |
| PoC-8 | wujie 承载工作台的兼容性；Module Federation 能力 | qiankun / wujie 已核对文档，实际兼容性 unverified；Module Federation 未核对 | 若 PoC-5 体验不可接受，再做 wujie 专项验证 |

---

## 8. 决策记录（2026-12-21）

| 决策 | 结论 | 对方案的影响 |
| --- | --- | --- |
| 自有页面的挂载方式 | **全部 iframe**；门户做成 **MPA**，按纵向拆分以业务域为单位提供 HTML 入口 | shell 不渲染业务页面，注册表只有 `iframe` / `link` 两种挂载；`apps/console` 并入门户成为业务域入口；新增业务域粒度规则（4.3）与“shell 不是交互层”的 bridge 边界（4.5）；`@eap/vite-config` 以 MPA 多入口为核心 |
| 是否迁移 `apps/web`、`apps/desktop` 到 `dsh-packages/apps/` | **门户跑通后（P4）迁移** | P1–P3 不动这两个目录；P4 一次性迁移并修正全部路径引用 |
| 桌面端形态 | **先 D1（工作台主窗口 + 门户独立视图），再 D2** | P5 先做 D1；注册表需支持按运行环境替换工作台的挂载方式 |
| 门户 API 来源 | **先静态菜单 + MSW，控制面落地后接 `@eap/transport`** | P2 引入 MSW；P6 逐个替换为真实接口；MSW 保留给 `dev:ui` 与测试 |
