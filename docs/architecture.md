# 架构与模块归属

## 产品目标

初版 Vue UI 对齐固定 DSH 基准的主要视觉与交互：聊天、工作区、设置、插件和侧栏。之后允许自主调整界面，跟随上游的数据、运行时与协议，不要求长期逐文件或逐像素一致。

唯一生产路径为：DSH CLI/profile → 官方 Node Host → 注入启动清单的 Web Shell → Cordis 客户端插件 → Vue Slot Renderer → Vue UI。不能使用独立 Vite 空壳、静态演示或旧 EAP API 网关替代这条路径。

## 三层职责

| 层 | 实际路径 | 策略 |
| --- | --- | --- |
| 官方运行时与 S2 基线 | `frontend/build-overrides/tarballs/`（`upstream-lock.json` 固定 SHA） | 保留官方 Core、Cordis、Host、RPC 与非 UI 业务实现；S2 Vue `lib/client.js` 必须与 `dsh-api-remotes` 等中心化服务保持契约一致 |
| 数据与通信（原样复用） | `dsh-client-connection`、`dsh-client-store`、`dsh-client-modules`、`dsh-client-locale`、`dsh-api-remotes` | 保留数据来源、RPC、`staticLinked` 与模块加载语义；不得在 `dsh-packages/` 重建第二套 Store 或连接层 |
| Vue Adapter | `frontend/dsh-packages/client/ui-slots/`、`ui-renderer-vue/`、`vue-ui/primitives/src/vue-observable.ts` | 保留官方注册/选择协议，替换组件类型、订阅绑定和生命周期 |
| S3 Vue 包 | `frontend/dsh-packages/client/`、`frontend/dsh-packages/vue-ui/primitives/` | 承载 Vue Runtime（`ui-vue`）、共享组件身份与已迁出的功能 UI 源码 |
| Web Shell | `frontend/apps/web/`（门户跑通后 P4 迁至 `frontend/dsh-packages/apps/web/`）、`frontend/dsh-packages/client/web/` | 官方启动顺序，Vue 共享模块身份（`PLATFORM_MODULES`） |
| 外层门户与自有模块（L1/L2） | `frontend/portals/`（MF Host 基座）、`frontend/modules/`（`website`/`admin`/`console`/`workspace` 等 MF Remote 模块）、`frontend/packages/*`、`frontend/internal/vite-config/` | 同栈模块通过 `@module-federation/vite` + `@module-federation/runtime` 动态加载并支持 Admin 热升级；DSH 工作台通过 `iframe` 零改动隔离接入，**MF 绝不进入 `dsh-packages/` 与 `apps/web`**；不镜像 DSH Session/Workspace 状态，详见[门户与动态模块基座方案](frontend-portal-mpa.md) |
| 工程工具 | `frontend/internal/`、各包 `vite.config.ts` | 保留 Vite+ CLI（`vp`）、`dsh-pack`、`dsh-overrides` 校验与 `@eap/vite-config`（仅服务自有应用/包，不用于 `apps/web` 与 DSH 客户端插件） |

## 门户运行时边界

`@eap/portal-runtime` 管理路由守卫、MF 加载与 iframe 生命周期，不持有 DSH 业务状态。`portals/portal/src/shell/registry.ts` 创建唯一门户注册表，供 Shell、路由与发布管理共同使用。控制面清单只更新已配置的 Remote，不改变 DSH 挂载方式。发布事件只是通知；基座重新读取清单并确认版本、入口和来源，再激活模块。加载失败恢复当前浏览器的旧配置与路由，**不代表控制面发布已撤销**。

## 分层覆盖规范（当前基线见 `frontend/upstream-lock.json`）

基于 `dsh-v0.3.0-rc.1`（`bb6cdc38`），Vue 3 迁移的覆盖清单分为四类（`staticLinked` 仅保留 `client-store`；`ui-slots`、`ui-primitives`、`ui-dockkit` 均为 `immediately: true` 的动态客户端插件）：

1. **一、同名包覆盖清单（P0，共享模块身份）**
   - 适用：`ui-slots`（`@deepseek-ai/dsh-client-ui-slots`）、`ui-primitives`（`@deepseek-ai/dsh-client-ui-primitives`）、`ui-dockkit`（`@deepseek-ai/dsh-client-ui-dockkit`）。
   - 机制：保持官方 npm 包名、Row ID 与 `PLATFORM_MODULES` 模块身份，内部替换为 Vue 3 实现；必须保留 `dsh.client` manifest（`immediately: true`）、`lib/client.js` 构建产物与样式元数据。
2. **二、同 Row ID 覆盖清单（P0–P2，Profile / Patch 替换）**
   - 适用：`ui-react`（由 `ui-vue` 替换）、`ui-renderer`（`ui-renderer-vue`）、`ui-layout`（`ui-layout-vue`）及各纯界面功能插件（`ui-responsive`、`ui-session`、`ui-session-status`、`ui-conversation`、`ui-chat`、`ui-sidebar*`、`ui-context-menu`、`ui-approval`、`ui-settings*`、`ui-account-notifications`、`ui-connector-account`、`ui-session-panel`、`ui-file-actions`、`ui-open-in-app`、`ui-action-cards`、`ui-plugin-recommendations` 等）。
   - 机制：在 Profile / Patch 层保持官方 Row `id`，使用独立 Vue 包（建议 `*-vue` 命名）替换；包含 Host 与 Client 双端实现的插件，保留 Host 端，仅迁移 Client 端框架相关代码。
   - 过渡说明：`ui-renderer-vue`、`ui-settings-account`、`ui-action-cards`、`ui-plugin-recommendations` 等当前在 `dsh-packages/client/` 中暂沿用原包名以兼容 `bundle/web-app` 的 `cordis.patch.yml`；后续随 `bundle/web-app` Patch 适配逐步收口为独立 `*-vue` 包名。
3. **三、保留同名包，最小化适配清单**
   - 适用：`client/web`（含 `platform.ts` 与 `seed.ts`）、`dsh-pack`（Vue SFC 编译与 external 支持）、`client/ui-theme`、`client/ui-shortcuts`、`client/resources`、`bundle/web-app`、`apps/web`、`apps/desktop`、`test-support/client-runtime`、`scripts/verify-client-packages`。
   - 机制：不新增替代插件、不改变包身份，仅做 Vue 共享模块基线与构建适配。
4. **四、不覆盖、直接复用清单**
   - 适用：`client/modules`、`client/store`（`staticLinked`）、`client/config`、`client/connection`、`client/hmr`、`client/script-realm`、`client/script-realm-iframe`、`api-remotes`、`boot/app-boot`、`apps/desktop-host`、`apps/cli` 及 Cordis / Core / Session / Host / Agent / Plugin SDK / Package Manifest / RPC / Typert。
   - 约束：禁止在 `dsh-packages/` 中覆盖上述非 UI 核心服务（由 `vp run verify:overrides` 自动校验阻断）。（注：`remote-connection` 当前仅因 Client 端配对/扫码 UI 暂留 `dsh-packages/client/`。）

包名与源码约定：`.tsx` 内使用 Vue render function 或 `defineComponent`，不代表 React。

## 唯一权威状态源

Session、Workspace、连接、流和持久化仍由官方数据对象与 Host 服务拥有。Vue 只订阅不可变快照。布局、选择、草稿等 UI 状态使用官方声明式 Store；组件私有状态使用 Vue ref/computed。不得用 Pinia 重建业务 Session 状态，不得手工建立第二条 RPC 或订阅路径。

## Slot / Factory / 订阅

保留 `single`、`list`、`keyed`、`chain`、`hoc` 及 `root`、`session-maybe`、`session` 语义。父组件通过 children 声明和授权子 Slot。注册必须返回随 Cordis fiber 销毁的 disposer。

Factory 的定义、每个渲染位置的实例、scope 及 Store 身份分开管理。Vue Adapter 负责注册变更通知、标准席位、错误隔离和卸载，业务组件只接收派生 props，不持有 ctx。

Vue selector 返回只读 ShallowRef；这属于必须显式登记的类型适配，不能将改变签名的文件标成官方原样同步。订阅需要覆盖首次读取与订阅之间的更新、相等切片、source 切换、异常与 scope 释放。

## 插件边界

保留 Cordis、模块表和 Host 插件生命周期，不承诺 React UI 插件二进制兼容。React 专用插件必须移植为 Vue 后启用；不能为了某个旧插件重新引入 React Runtime、React Bridge 或旧 EAP shim。

`backend/`、`py-backend/` 和 `dsh-personal/` 均不得成为新 frontend 的运行或构建依赖。官方 Node Host 位于 frontend 的官方包结构中，它不是已废弃的 EAP 后端。
