# 基于 DeepSeek Harness 的自定义 Agent 应用系统架构设计

> 溯源基线：`J:\Code\deepseek-harness`（官方 SHA `ca33fd6843b205e279c7ccb6cb73a472c78f5760`）与 `J:\Code\Engineering-Automation-Platform`（main tip `45b50e54`）。

---

## 0. 核心架构前提

| 前提 | 源码事实 | 架构结论 |
|---|---|---|
| React Runtime | 源码中已无 `ui-react`/`ui-reference`/`ui-renderer`；`store`/`ui-vue` 中的 `react` 仅存在于包描述文字或测试 fixture。 | React runtime 已清除，无需双运行时或桥接层。真正的耦合是**浏览器对官方 Node Host 启动清单的绑定**。 |
| Node Host 与 RPC | Vue 前端依赖官方 Node Host（`apps/web` + `packages/host/webserver` + `packages/api/gateway` + `packages/client/connection`）注入 `__DSH_BOOT__` 启动。 | 目标是**解耦而非默认删除**：默认保留官方 Web Host/RPC 作为通道 A 基线（LK-2），是否替换取决于阶段 1 覆盖矩阵 PoC。 |
| 控制面语言与 SDK | 官方提供 Python SDK，以 stdio JSON-RPC 驱动 `dsh --profile sdk` 子进程（`python/README.zh.md`）。 | Python 作为控制面有官方通路，无需重写 `agent-loop`。关键在于划分**哪些能力留在引擎进程内，哪些外移到控制面**。 |

---

## 1. 能力归属判定

按**状态归属、资源依赖、信任边界、可替换性（dsh seam）**四维划分为四类：

| 类别 | 归属 | 典型能力 | 判定依据与迁移约束 |
|---|---|---|---|
| **A · 浏览器 local** | 前端 | `vue-ui` 组件、Slot/Factory 生命周期、Transport 客户端、草稿/布局/输入、主题与 locale | 无权威状态；Session/Workspace 状态属于官方 Store，UI 只订阅快照。可整体替换，须保留官方 Slot kind/scope/授权/优先级语义。 |
| **B · 引擎内聚 local** | dsh 引擎进程 | `agent-loop`、`session` 日志与投影、`system-prompt` 组装、`tools` 注册表与执行流水线、`scope`、事件总线、`subagent/team` 运行时 | 依赖 Cordis 同进程语义（`ctx.effect()`、waterfall `next()`、模型可见即已记录不变量）。**不可外搬**，否则等于重写引擎并丧失升级能力。 |
| **C · 可替换 seam** | 边界可切换 | `llm`、`fs`、`shell`、`subprocess`、`sandbox`、`terminal`、`skills`、`mcp`、`environment`、`storage`、`credentials`、`commands`、`deliverables` | dsh 定义为 Service Definition / Provider / Consumer 三角色。**解耦主抓手**：优先复用官方 Provider，按需在 `runtime/plugins` 注册自定义或 Remote Provider。 |
| **D · 控制面 service** | 控制面（暂定 Python） | 知识库、规则、专家定义、身份与租户、设备与工作区注册绑定、**交接工件/规约权威状态**、审计、长期任务调度、引擎监管与会话路由、设备权限审批 | 跨用户共享持久状态、无 token 级实时事件约束；监管与路由属于控制面职责。控制面可替换语言（需 API/事件/权限/恢复行为一致）。 |

---

## 2. 目标分层架构

```mermaid
flowchart TB
  subgraph L1["L1 入口层 · Vue + Vite + monorepo"]
    E1[Web 工作台]
    E2[原型入口]
    E3[管理控制台]
  end
  subgraph L2["L2 前端能力层"]
    U1[vue-ui 领域组件]
    U2[Slot/Factory 适配层]
    U3[Transport 客户端]
  end
  subgraph L3["L3 控制面（暂定 Python）"]
    P1[API 网关 / 鉴权]
    P2[领域服务<br/>知识·规则·专家·身份·交接]
    P3[引擎监管器<br/>进程拓扑 + 路由 + 恢复]
    P4[Device Gateway<br/>设备注册 · 权限审批]
  end
  subgraph L4["L4 协议边界 · 混合协议"]
    T1[REST 业务 + SSE 单向流]
    T2[官方 WebSocket RPC 代理]
    T3[stdio JSON-RPC SDK]
    T4[WSS Device Channel]
  end
  subgraph L5["L5 dsh 引擎 · runtime wheel 内置"]
    H1[官方 Web Host<br/>dsh web + 前端产物]
    G1[agent-loop]
    G2[session 日志与投影]
    G3[tools 流水线 + system-prompt]
  end
  subgraph L6["L6 能力 Provider 层"]
    C1[官方默认 Provider]
    C2[自定义 Provider<br/>知识 · 规则 · 专家]
    C3[Remote Provider<br/>设备能力转发]
  end
  subgraph L7["L7 执行环境"]
    R1[Server Local]
    R2[Device Local 用户电脑<br/>Local Host]
    R3[SSH Remote]
    R4[Sandbox]
  end
  subgraph L8["L8 基础设施"]
    I1[(关系库)]
    I2[(全文 / 符号索引)]
    I3[(对象存储)]
    I4[(向量库 按需)]
  end
  E1 --> U1
  E2 --> U1
  E3 --> U1
  U1 --> U2 --> U3
  U3 --> T1
  U3 --> T2
  T1 --> P1
  T2 --> P1
  P1 --> P2
  P1 --> P4
  P1 --> H1
  H1 --> G1
  P2 --> P3
  P3 --> T3
  T3 --> G1
  G1 --> G2 --> G3
  G3 --> C1
  G3 --> C2
  G3 --> C3
  C3 --> T4
  T4 --> P4
  C1 --> R1
  C1 --> R3
  C1 --> R4
  C3 --> R2
  P2 --> I1
  P2 --> I2
  P2 --> I3
  P2 --> I4
```

**核心依赖方向**：
- 浏览器只连接 L3 控制面，不直连 L5 引擎。
- L5 存在两个入口：通道 A 为控制面反代 wheel 内置官方 Web Host（`P1 → H1 → G1`，默认基线）；通道 B 为 `engine_host` 经 stdio JSON-RPC 直驱（`P3 → T3 → G1`，候选通道）。两者是否共享同一 Cordis Context 须经阶段 1 PoC 验证（LK-22）。
- L6 Provider 由 L5 通过 seam 选择，L3 通过配置声明 Provider；用户电脑（Device Local）必须经独立授权的 Local Host 访问。

---

## 3. 模块边界与职责

### 3.1 目录边界：`frontend` / `backend` / `runtime` / `local-host` 四分同级

- **仅 `frontend/` 采用 monorepo**（pnpm workspace）；`backend/`（Python 控制面）、`runtime/`（Node 引擎侧 TS 插件，跑在引擎进程内）、`local-host/`（用户设备执行端）各有独立依赖、构建与信任边界。
- 官方 `deepseek-harness` 作为外部只读仓库（pinned SHA），不进入产品目录树。

```text
Engineering-Automation-Platform/
├── frontend/                          # 唯一 monorepo：DSH 四层覆盖包 + 自有基座/模块/基础包
│   ├── portals/                       # 平台基座父级目录（MF Host，如 portals/portal，见 frontend-portal-mpa.md）
│   ├── modules/                       # 可热插拔同栈业务模块父级目录（MF Remote：website / admin / console / workspace[含原型器]）
│   ├── apps/                          # 仅暂存 P4 迁出前的 DSH 宿主入口（web / desktop / desktop-host）
│   ├── dsh-packages/                  # DSH 四层覆盖内核与 62+ Layer-2 *-vue 工作区包（按 dsh-v0.3.0-rc.4 收口）
│   │   ├── apps/                      # P4 迁入：DSH 宿主入口（web / desktop / desktop-host；完整 DSH 界面后续可能不直接使用，优先按需复用部分界面模块）
│   │   ├── client/                    # ui-renderer-vue / ui-slots / ui-vue / 适配插件
│   │   └── vue-ui/                    # primitives 及各业务 UI 包（需抽离为无状态纯展示组件进 packages/ui 后再供 modules/* 复用，禁止 modules/* 直接依赖绑定 DSH 运行时的包）
│   ├── internal/                      # vite-config（@eap/vite-config，支持 MF 与 MPA）、dsh-pack、dsh-overrides、lint-configs 等
│   ├── packages/                      # 产品共享基础包（@eap/*，在 MF 中作为 singleton shared）
│   │   ├── access/                    # 应用/模块注册表（remote-mf / iframe / link）、菜单与权限过滤
│   │   ├── app-bridge/                # 外部受控 iframe 应用通信协议
│   │   ├── transport/                 # 浏览器↔控制面：REST/SSE + 代理适配（/api/eap/*）
│   │   ├── api-client/                # 由 backend/contracts 生成的 TS 绑定
│   │   └── layout/ ui/ theme/ preferences/ stores/ utils/
│   ├── build-overrides/               # 混合产物区（不进 workspace）
│   │   ├── tarballs/                  # 已收敛为 9 个核心非 React tarball（UI 包已迁出为 dsh-packages/*）
│   │   └── scripts/                   # overrides 生成与校验脚本
│   ├── pnpm-workspace.yaml            # 列 portals/*、modules/*、apps/*、!apps/desktop-host、dsh-packages/*、packages/*、internal/*
│   └── tools/upstream-sync/           # 固定 SHA 上游同步工具
├── backend/
│   ├── py/eap-server/                 # Python 控制面（gateway / domain / engine_host / adapters / contracts）
│   └── contracts/                     # 产品业务契约（JSON Schema/OpenAPI + TS/Pydantic 生成器）
├── runtime/
│   ├── plugins/                       # 自定义 dsh 插件（ctx.skills / ctx.tools / ctx.mcp / ctx.commands）
│   ├── profiles/eap.yml               # 组合包：base + 产品 patch + 树外插件
│   └── patches/*.yml                  # 可重放有序 patch
├── local-host/                        # 独立部署单元：agent / permission / channel（阶段 3 PoC 后定形）
├── deploy/
├── tests/                             # 跨单元契约与 E2E 测试
└── docs/
```

#### 3.1.1 包级归属决策表

前端包按**源码来源三层（S1/S2/S3）**与**引擎部署维度（C1/C2）**正交划分，以依赖引入为默认基线，仅 S3 进入 `frontend/` 源码树：

| 类别 | 范围 | 进入源码树 | 接入与维护方式 |
|---|---|---|---|
| **S1 · 纯依赖引入（默认）** | Host、C1 引擎、官方 Web Host、Node 侧 Cordis 内核、host 入口、React-free 内核插件（`client/store`、`connection`、`modules`、`locale`、`config`、`hmr`、`resources`、`file-upload`、`shortcuts`、`product-analytics`、`script-realm*`） | ❌ 不进 | 锁版本 npm `@alpha` 或 pinned SHA tarball，与 Host **严格同版本**；`client/connection` 承载官方 WebSocket RPC（默认基线）。 |
| **S2 · 依赖产物同名覆盖** | 95 个 `__ModuleLoader__` Vue client bundle（`vue-ui/chat`、`layout`、`plugins`、`settings`、`theme`、`workspace` 等业务 UI） | ❌ 不进（tarball 产物） | `overrides` 指向 `build-overrides/tarballs/`。**仅替换浏览器侧 `lib/client.js`**，保留官方 `package.json` 与预编译 `lib/index.js` 组成混合包（规避 Node ABI 冲突与未降级 `@Remote` 装饰器）。受版本对齐约束（LK-26）。 |
| **S3 · 自持源码最小内核** | `apps/web`、`client/ui-renderer-vue`、`client/ui-slots`、`client/ui-vue`、`vue-ui/primitives` | ✅ 进 | `apps/web` 一次 Vite build 产出前端壳（含 Vue 版 `PLATFORM_MODULES` + staticLinked 库内联），同名覆盖 `dsh-web-frontend`。替换单位必须是**整组 UI Composition**（壳 + roster + renderer），禁止单包替换。 |
| **B · 产品自主包** | `frontend/packages/{transport, api-client}` 及后续自研业务 UI | ✅ 进 | `independent`；`api-client` 由 `backend/contracts` 生成，禁止手写。 |
| **C1 · 引擎内聚** | `core/*`、`session*`、`subagent`、`host`、`api`、`sdk`、`boot`、`bundle`、`preset`、`goal`、`plan`、`todo`、`workflow`、`team`、`guard`、`spill`、`settings`、`identity`、`account`、`connector`、`feedback`、`workspace`、`jobs`、`schedule`、`lsp`、`terminal`、`ssh`、`subprocess`、`browser-use`、`computer-use`、`experimental`、`test-support`、`ptc-runtime`、`typert`、`util`、`pack.*`、`telemetry`、`acp` | ❌ 不进 | 直接消费官方 runtime wheel，**零修改、不写插件**。 |
| **C2 · 可扩展 seam** | `llm`、`mcp`、`fs`、`shell`、`sandbox`、`credentials`、`storage`、`deliverables`、`document`、`attachment`、`context`、`compaction` | ❌ 不进 | wheel 提供 Definition + 默认 Provider；**优先复用官方 Provider**，仅官方不满足时在 `runtime/plugins` 注册自定义 Provider。 |
| **D · 明确排除** | 见 3.1.2 | ❌ 删除 | 不进入任何产品单元。 |

> 注：上表中的 S1/S2/S3 为前期解耦分析模型；当前 `frontend/` 实际源码组织已进一步收口为 `dsh-v0.3.0-rc.4` 四层覆盖规范（见 [architecture.md](architecture.md) 与 [acceptance.md](acceptance.md)，S2 UI tarball 已清零并转为 `dsh-packages/` 工作区 `*-vue` 包，仅保留 9 个核心非 React tarball），门户层结构以 [frontend-portal-mpa.md](frontend-portal-mpa.md) 为准。

#### 3.1.1.1 引擎运行时部署形态

- **生产引擎分发采用官方 runtime wheel**（`deepseek-harness-runtime-bin` + 同版本 `deepseek-harness-sdk`）：内置 dsh CLI、封闭 Node 依赖树与官方 `dsh web` 前端产物，**无需部署系统 Node.js**。
- **开发期/前端依赖引入采用 npm `@alpha` 锁版本**（或 pinned SHA 自建 tarball）：两者按场景分离，互不冲突。
- **运行时约束**：
  - `deepseek-harness-sdk` 与 runtime wheel 版本必须严格一致；支持平台为 Linux x64/arm64、macOS x64/arm64、Windows x64（**无 Windows arm64**）。
  - `engine_host` 必须显式设置非空 `DSH_HOME`（不回退 `~/.dsh`）。
  - 树外插件（C2）通过 `dsh plugin --profile eap` 安装，包操作所需 Node/pnpm 使用官方 `download_primary_runtime()` 的锁定载荷；Office sidecar 等可选资源按需显式下载。

#### 3.1.2 明确排除清单与边界规则

| 排除路径 | 排除原因 |
|---|---|
| `apps/{cli, desktop, desktop-host, desktop-publisher, plugin-market-generator}` | 产品入口为 `web` 与 `desktop`（`frontend/apps/desktop` 已纳入前端 workspace 作为桌面端维护源码，`deepseek-harness/` 保持只读上游检出）。`desktop-host` 仍保持上游原样复用，不进前端 workspace。 |
| `snapshots/`、`scripts/`（除 `tools/upstream-sync/`）、`vendor/`、`native/`、`python/`、`benchmarks/`、`website/`、`patches/` | 属引擎、基准测试或官方打包基础设施，不进入前端源码树。 |

**核心边界规则**：
1. **白名单准入**：`frontend/` 顶层目录、S3 自持源码、`overrides` 条目须显式登记；`pnpm-workspace.yaml` 仅保留 `apps/*`、`dsh-packages/client/*`、`dsh-packages/vue-ui/*`、`packages/*`（必须使用两级 glob），`build-overrides/` 不进 workspace。
2. **单向依赖**：`packages/` → `dsh-packages/`；前后端分别消费 `backend/contracts` 生成物，互不依赖源码。
3. **版本对齐**：S2 混合包与 S3 前端壳须由与官方 Host **同一 pinned SHA** 构建（LK-26）。

### 3.2 各模块职责边界

| 模块 | 拥有 | 禁止越界 |
|---|---|---|
| `frontend/apps/*` | 入口路由、页面组合、场景壳；`apps/web` 负责 Vue 前端壳一次构建与 `ctx.uiRenderer.mount` | 业务状态、RPC 实现、Session 状态 |
| `frontend/dsh-packages/*`（S3） | Slot 注册/选择/授权/销毁、Factory 生命周期、错误隔离、Vue Runtime 供应、`useObservableSelector`、Vue Root 挂载 | Session/Workspace 状态、第二套 Store、引擎本体 |
| `frontend/packages/{transport, api-client}` | REST/SSE 连接、重连、取消、契约生成绑定 | 组件渲染、领域语义、直连引擎 |
| `frontend/build-overrides/`（S2） | 95 个 Vue client bundle 混合包、前端壳构建产物、整组 UI roster patch | 进入 workspace、改写 Node 侧 host 入口或元数据 |
| `backend/contracts/schema` | 产品业务 RPC、事件、交接工件的唯一类型真源 | 具体实现、语言特有逻辑 |
| `backend/py/eap-server` | `gateway`（认证/SSE/反代）、`domain`（D 类权威状态）、`engine_host`（生命周期/路由/恢复）、`adapters` | Agent 轮次编排、工具执行、实时 token 细节 |
| `runtime/{plugins, profiles}` | C2 自定义 Provider、场景命令插件、组合包与有序 patch | 业务规则权威数据、修改官方源码 |

---

## 4. 关键依赖关系与集成契约

### 4.1 浏览器 → 控制面（L2 → L3）

**按能力选择混合协议**：

| 通道 | 用途 | 定位 | 路由前缀约定 |
|---|---|---|---|
| HTTP / REST | 业务管理、知识库 CRUD、文件上传下载 | 产品业务一元请求 | `/api/eap/*`（与 DSH Host `/api` 隔离） |
| SSE | Agent token 流、任务进度、单向事件 | 单向流推流 | `/api/eap/events/*` |
| 官方 WebSocket RPC | DSH 工作台、Slot/Factory、PTY、浏览器控制、插件自定义 RPC | **保留**，由控制面反代 | `/api`、`/api/remote.mux`、`/plugins`、`/connect`、`/open-in-app` |
| WSS Device Channel | Local Host 长连接、设备事件、远程执行 | 用户设备通道 | `/api/eap/device-ws`（或独立设备网关端口） |
| stdio JSON-RPC | 控制面 ↔ 受管 DSH 引擎 | SDK 候选通道 | 进程内 IPC |

**RPC 信封与取消语义**：
- `AbortSignal` 不跨网络序列化，由前端 Transport 本地消费并发送独立 `RpcCancelRequest`：
  ```ts
  interface RpcRequest { requestId: string; method: string; params: unknown; deadline?: number; idempotencyKey?: string; }
  interface RpcCancelRequest { requestId: string; reason?: string; }
  type RpcResult<T> = { ok: true; value: T } | { ok: false; error: { code: string; details?: unknown } };
  ```
- 必须区分五种取消语义：**Request Cancel**、**Turn Cancel**、**Tool Cancel**、**Process Kill**、**Stream Unsubscribe**；后三者须映射回官方 cancellation 事件。

**契约三域分离**：
- **DSH 官方协议**：由官方源码/生成物定义（pinned SHA），产品不重定义。
- **产品业务 API**：由 `backend/contracts`（OpenAPI / JSON Schema）定义，生成 TS 与 Pydantic 绑定。
- **Local Host 设备协议**：独立 schema 定义，供控制面与 `local-host/` 共用。

**事件恢复契约（按 `eventId` 幂等，不承诺全局 Exactly Once）**：

| 事件类别 | 恢复方式 | 投递保证 |
|---|---|---|
| Session 持久化事件 | 从 Session Log 按 sequence 续传 | 可恢复，幂等重放 |
| Token Delta | 通过最新消息快照恢复 | 快照级 |
| 审批事件 | 必须持久化 | 至少一次 + 幂等应答 |
| Terminal 输出 | 独立环形缓冲 + 重连游标 | 缓冲窗口内可恢复 |
| 文件监听 | 丢失后重新扫描工作区 | 最终一致 |

### 4.2 控制面 → 引擎（L3 → L5）

- **双通道演进**：
  - **通道 A（默认基线）**：控制面反向代理官方 `/api` 与 `/api/remote.mux` 到 wheel 内置的 `dsh web`。
  - **通道 B（候选）**：`engine_host` 经 Python SDK / stdio JSON-RPC 直驱无头任务或业务控制。
- **Runtime 所有权（LK-22，阶段 1 强制 PoC）**：必须在同一 `DSH_HOME` 与 profile 下验证官方 Host 与 SDK 是否共享同一 Cordis Context、Session Log 与审批/取消状态。若无法共享（双引擎导致日志冲突与重复执行），则 SDK 仅作为独立无头执行器，或改由在现有 Runtime 内挂载自定义 DSH 控制插件暴露控制面接口。
- **SDK Capability Coverage Audit（阶段 1 强制）**：逐项比对 Web Host API 与 Python SDK（重点覆盖取消、审批、Replay、Workspace 订阅、动态插件资源发现、Slot/Factory、PTY、浏览器控制、自定义 RPC、Boot Manifest），未通过前不移除通道 A。
- **会话路由与拓扑**：`engine_host` 维护 `sessionId ↔ 引擎进程` 路由表并显式设置 `DSH_HOME`；多 Worker 部署时路由表外置共享（如 Redis）。单引擎多 Session 与进程拓扑（全局单引擎 / 每租户 / 每工作区 / 每会话 / 引擎池）须在阶段 1 实测内存基线后裁决。
- **引擎生命周期状态机**（记录审计日志，覆盖超时、stdout/stderr 隔离、IPC 背压、孤儿进程清理、崩溃后幂等恢复）：
  ```text
  STOPPED → STARTING → READY ↔ BUSY → DRAINING → STOPPED
                  ↘ START_FAILED    ↘ CRASHED → RECOVERING → READY / STOPPED
  ```

### 4.3 引擎 → 能力（L5 → L6）

包归属（Upstream/Adapted/Independent）与运行位置（Browser/Control Plane/Engine/Local Host/Remote）相互正交。**优先复用官方 Provider**，仅在官方实现不满足需求时通过 seam 扩展：

| seam | 官方默认 | 产品扩展 | 运行位置 |
|---|---|---|---|
| `ctx.llm` | 官方模型适配器 | 控制面代理（凭据集中） | Engine ↔ Control Plane |
| `ctx.fs` / `ctx.shell` | 官方 local provider | SSH / Remote Provider | Engine / 执行环境 |
| `ctx.sandbox` | 官方策略 | 控制面下发执行策略 | 执行环境 |
| `ctx.skills` | `skill-filesystem` | 自定义 `SkillProvider` | Engine ↔ Control Plane |
| `ctx.mcp` | stdio MCP server | 控制面 MCP 桥接 | Engine ↔ 执行环境 |
| `ctx.commands` | 官方命令注册表 | 自定义场景命令（如 `/prototype-refine`） | Engine |
| `ctx.deliverables` | present / 工作树快照 | 控制面只读日志事件提取 | Engine |
| `ctx.approval` | waterfall 应答 + `ask`/`never` | UI/设备侧人类应答者与危险操作审批 | 跨 Engine / Local Host |
| `ctx.environments` 等 | 本地 / SSH 环境选择 | 接入四种执行环境 | Engine → 执行环境 |
| `ctx.workspaceFiles` / `terminalController` / `sessionController` | 官方 Host Remote 服务 | 设备通道映射 | Engine ↔ 执行环境 |
| `ctx.remoteAccess` / `ctx.authorization` | 方法访问控制与授权注册 | 设备授权与撤销 | Control Plane |
| `ctx.sessionPersistence` / `ctx.storage` | 会话与通用持久化 | 控制面持久化适配器 | Engine ↔ Control Plane |

阶段 1 须输出 **Seam 服务图**，明确每个 seam 的 Service Owner、Default Provider、是否支持 Replacement/Composition、Scope、Priority、Lifecycle、Hot Reload 与 Permission。控制面只管理资产、策略与实例，不重实现 DSH 已有能力。

### 4.4 独立入口场景：原型 → 开发交接

采用**双层编排**：Agent 运行期编排（`/prototype-refine`、`/handoff-fork`、`agent.inject()`、`ctx.agents.create({isSeeded:true})`）由 `runtime/plugins` 承载；业务编排（交接单版本化权威状态、跨用户审批、失败重试与补偿）由 `backend/py/eap-server/domain/handoff` 承载。

```mermaid
sequenceDiagram
  participant U as 用户（原型入口）
  participant FE as frontend/modules/workspace（原型器）
  participant GW as backend/py/eap-server/gateway
  participant PL as runtime/plugins（自定义 dsh 插件）
  participant DM as backend/py/eap-server/domain/handoff
  participant EN as dsh 引擎 sidecar

  U->>FE: 绘制/描述原型
  FE->>GW: POST /handoff/start {原型工件}
  GW->>DM: 创建交接单（版本化工件，权威状态）
  GW->>PL: ctx.commands.execute(/prototype-refine, 附件=工件)
  PL->>EN: agent.inject(工件摘要) + turn/start
  EN-->>PL: 流式事件（agent/assistant-stream）
  PL-->>GW: 转发建议流
  GW-->>FE: 实时展示完善建议
  U->>FE: 确认交接
  FE->>GW: POST /handoff/commit
  GW->>DM: 冻结工件快照，生成开发规约
  GW->>PL: ctx.commands.execute(/handoff-fork, 附件=快照)
  PL->>EN: agents.create(isSeeded=true，继承前缀)
  EN-->>PL: 开发 Agent 开始实现
```

- **交接状态机**：`DRAFT → REFINING → APPROVED → FROZEN → DISPATCH_PENDING → SESSION_CREATED → IMPLEMENTING → VERIFYING → COMPLETED`（含 `FAILED` / `CANCELLED` / `RETRY_PENDING`），派发携带幂等键。
- **门户工作台跳转衔接**：`SESSION_CREATED` 后，作为同栈 MF Remote 的 `modules/workspace` 直接通过基座路由打开或聚焦 DSH 工作台 `iframe` 标签，并传入只读会话定位参数（如 `?sessionId=...`），工作台保持 `bridge: false` 与官方入口零改动（见 [frontend-portal-mpa.md](frontend-portal-mpa.md) §4.5）。
- **结构化工件**：包含 Design Tree / Layout Constraints / Design Tokens、Component Mapping / Interaction Spec / Data Schema、Asset Manifest / Reference Screenshot / Acceptance Rules / Revision History，支持实现结果视觉比对。

### 4.5 执行环境与 Local Host（用户电脑访问）

明确区分四种执行环境：**Server Local**（服务器）、**Device Local**（用户电脑，经 Local Host）、**SSH Remote**（SSH 主机）、**Sandbox**（隔离环境）。

**Local Host 核心组件**（用户设备主动发起 WSS 连接到控制面 Device Gateway）：
- Device Registry、Local Host Runtime（保留本地拒绝能力）、Capability Discovery、Workspace Routing、Permission Broker（目录授权、危险操作确认、路径穿越与符号链接防护、权限撤销）、Remote Provider（经官方 seam 转发）。
- 现有 `apps/desktop` / `apps/desktop-host` 短期内按 [frontend-portal-mpa.md](frontend-portal-mpa.md) §4.8 承担桌面端门户与工作台双容器演进（D1 → D2），长期作为 Local Host 启动器与进程管理参考基线（是否内置 Local Host 守护进程由阶段 1.5 ADR 裁决）。

**权威状态矩阵**：

| 数据 | 权威归属 |
|---|---|
| 用户、组织、租户、设备与 Workspace 注册/绑定 | Control Plane |
| Workspace 实际路径、文件内容、Git 状态 | 对应执行设备 |
| Session Event Log、Session 运行状态 | DSH Runtime |
| Session 所属用户、Session 路由关系 | Control Plane / Engine Supervisor |
| UI Store | 前端投影 |
| 交接工件 | Control Plane |
| 插件实际运行状态 / 期望启用状态 | 对应 Runtime / Profile 与控制面配置中选唯一来源 |

**安全与隔离原则**：
- `DSH_HOME` 仅隔离数据目录，不等于安全隔离；须独立设计租户、运行时、文件系统、进程、凭据、网络、设备七层隔离，业务权限与本地执行权限分别校验。
- Cordis 不是恶意插件沙箱；第三方后端插件视为高权限代码，凭据集中化须配合进程/凭据隔离（防止直读 `process.env`）。

#### 4.5.1 Local Host 形态裁决与能力绕过审计（LK-23 / LK-24）

阶段 1 须并行 PoC 比较 **Thin Local Host**（服务器跑 Agent、远程 Provider 转发设备能力）与 **Full Local Host**（用户电脑跑完整 dsh Runtime + 集中模型网关），并结合 **Capability Bypass Audit** 裁决：
- **Capability Bypass Audit**：逐插件检查是否绕过 `ctx.fs` / `ctx.shell` 直接调用 `node:fs`、`node:child_process`、`node:os`、`process.cwd()`、`process.env`、`node-pty`、Browser Use、LSP、MCP stdio、Git/SVN。若大量核心插件存在直接调用，Full Local Host 改造成本更低。

#### 4.5.2 设备权限分级、幂等与通道背压

- **权限分级**（显式声明隔离层，Shell 不以目录授权替代沙箱）：`Read Only` → `Workspace Write` → `Restricted Tools` → `Shell Execution` → `Full Device Access`。Local Host 须提供独立本地控制（暂停、撤销、终止任务、审计日志），Windows 默认不以管理员运行。
- **幂等与重试**：协议携带 `operationId` 与 `UNKNOWN` 状态（超时不等于失败）；读操作可重试，写操作需版本校验与幂等键，Git Commit / Shell / 删除 / 插件安装默认不自动重放，须先查询状态。
- **数据流最小化**：默认不整仓上传代码、不上传本地环境变量，Git/SSH 私钥留在执行设备，按任务最小化传输代码片段与 Terminal 输出。
- **WSS 通道分流与背压**：区分控制通道（心跳/审批/取消）、JSON-RPC、事件流、Terminal 环形缓冲流、大文件分块/HTTP、Browser 截图独立压缩流、LSP 专用流，防止大流量阻塞控制消息。

---

## 5. 技术选型、取舍原则与开发边界

| 决策点 | 选型 | 核心理由与代价 |
|---|---|---|
| 前端与目录 | Vue 3 + Vite+ CLI（`vp`）；仅 `frontend/` 用 monorepo | 保留已有 `vue-ui` 资产与 `vp` 构建体系；`backend/` / `runtime/` / `local-host/` 同级独立。 |
| 前端源码边界 | S1 纯依赖 + S2 混合 tarball + S3 最小内核（5 项） | 避免复制官方全量镜像；代价是需维护 `overrides` 清单与版本对齐（LK-26）。 |
| 引擎与运行形态 | 保留官方 Node/TS 核心 + runtime wheel 分发；通道 A（Host 代理）+ 通道 B（SDK 候选） | B 类内聚不可外搬；wheel 无需系统 Node（无 Windows arm64）。 |
| 控制面语言 | Python（FastAPI + Pydantic），**阶段 1.5 出 ADR 复核** | 适合知识库/AI 生态，但若 SDK 降为辅助且网关/监管占主导，需与 TypeScript / Java 做净收益对比。 |
| 协议与契约 | 混合协议（REST + SSE + 官方 WS RPC + WSS + stdio）；契约三域分离 | 不因后端语言重写双向通道或官方协议；需维护三域漂移检查。 |
| 知识/规则/专家 | 按语义分承载（Retrieval Tool、Approval/Hook、Agent/Profile、Command、Storage） | 避免将强制规则降级为提示词。 |

**六项取舍原则**：跟随上游优先于架构纯净度；seam 优先于分叉、复用优先于重写；Agent 与业务双层编排；每项权威状态唯一归属；换语言以行为契约一致为前提；先 PoC 验证再锁定不可逆决策。

### 5.1 开发环境与构建边界（LK-21）

**硬指标**：普通前端开发不得依赖完整产品构建，不得手动管理多个进程。

| 命令（阶段 P1-A 落地） | 用途 | 启动范围 |
|---|---|---|
| `pnpm dev` | 默认完整开发 | 自动拉起并回收所需服务 |
| `pnpm dev:ui` | 纯界面开发 | Vite + MSW，不启 Host / 控制面 |
| `pnpm dev:host` | 官方 Host 集成开发 | Vue + 受管 DSH Host |
| `pnpm dev:server` / `dev:plugin` / `dev:local` / `dev:e2e` | 专项/联调开发 | 按需拉起对应模块 |

**构建触发矩阵**：

| 修改内容 | Vue HMR | 插件构建 | Host 重启 | 全量构建 |
|---|---|---|---|---|
| Vue 页面 / 组件 / CSS | 是 | 否 | 否 | 否 |
| 产品业务 API / Python 代码 | 否 | 否 | 否 | 否 |
| Runtime 插件 / Profile 配置 | 否 | 增量 / 否 | 按需 | 否 |
| DSH 官方核心升级 / 发布产品 | 按需 / 否 | 按需 / 是 | 是 / — | 按需 / 是 |

---

## 6. 迁移与解耦演进路线

**实施原则**：先验证替代能力，再调整依赖关系，最后删除旧实现。

| 阶段 | 核心工作 | 门禁 / 验收 |
|---|---|---|
| **阶段 0 · 冻结基线** | 保留现有 Host、插件与测试；建立 `dsh-packages/`、`packages/`、`build-overrides/`、`backend/`、`runtime/` 空骨架（不删移文件）；锁定 SDK 与 wheel 同版本；固化来源三层台账与决策台账。 | 基线可复现，业务代码零破坏。 |
| **阶段 1 · 审计与 PoC** | **1A 静态审计**：SDK Coverage Matrix、前端依赖闭包（输出 S3/S1/S2 精确清单）、**版本对齐 PoC（LK-26，生产门槛）**、`build-overrides/scripts/` 纳入仓库、Seam 服务图与 Capability Bypass Audit、wheel 加载与 Desktop 复用评估。<br>**1B 四个纵向 PoC**：开发体验（LK-21）、Runtime 所有权（LK-22）、Thin vs Full Local Host（LK-23/24）。 | 静态审计与 PoC 报告齐备，淘汰无收益路线。 |
| **阶段 1.5 · 架构裁决** | 依据 PoC 裁决 Local Host 形态（Thin/Full/混合）、控制面语言（ADR）、双通道共享策略，关闭已淘汰锁。 | 裁决未产出前不建控制面。 |
| **阶段 2 · 最小控制面** | 实现 `gateway` 与 `engine_host`（先接通道 A 代理，再接通道 B SDK；多 Worker 共享路由表）；`runtime/profiles/eap.yml` 插件安装；双轨 feature flag 切换。 | 双链路事件序列一致（Replay 对比），动态插件无退化。 |
| **阶段 3 · Local Host** | 实现设备注册、WSS 通道、能力发现、工作区绑定、文件/Shell/Git、断线恢复与本地权限审批撤销。 | 授权访问有效，注销后不可访问，危险操作必审批，权限双端校验。 |
| **阶段 4 · 业务能力插件** | D 类权威状态迁入控制面（知识库 → 规则 → 专家 → 身份/工作区）；按语义扩展 C2 Provider。 | 知识注入可追溯，强制规则在工具执行层生效。 |
| **阶段 5 · 前端收敛** | 按 S1/S2/S3 收敛源码树与 `pnpm-workspace.yaml`；`cordis.patch.yml` 整组 UI roster 替换；清理构建脚本与 catalog；保留 Desktop 源码至 Local Host 定型。 | 每批满足 `failed to import = 0`、Vue 主界面完整渲染与版本对齐校验。 |
| **阶段 6 · 原型交接** | 实现 `modules/workspace` 原型搭建器、`domain/handoff`、结构化工件与交接状态机；`runtime/plugins` 承载 `ctx.commands` 与 `isSeeded` fork。 | 工件不可变、fork 继承正确、交接幂等、视觉比对通过。 |
| **阶段 7 · 协议替换评估** | 仅当阶段 1 矩阵证明 SDK 完整覆盖且插件全绿时，按需评估替换官方 Web Host / RPC。 | 不通过则永久保留通道 A。 |
| **阶段 8 · 观察与清理** | 观察稳定性与升级回归；仅清理已验证可替代的冗余实现，默认保留项不误删；同步 `upstream-lock.json` 与 `migration-manifest.json`。 | 回滚路径完整，用户数据无损。 |

---

## 7. 决策锁（Decision Lock）

| 锁 | 类型 | 决策 | 解锁条件 |
|---|---|---|---|
| **LK-1** | 原则 | 引擎保留官方 Node/TS 核心，不重写 | 官方停止维护或授权变更 |
| **LK-2** | 待验证 | 默认保留官方 Web Host/RPC（通道 A）；SDK 通道（B）经覆盖矩阵验证后才可替换 | 阶段 1 覆盖矩阵证明完整覆盖且插件回归全绿 |
| **LK-3** | 原则 | 控制面拥有 D 类权威状态及引擎监管、路由、事件转发、设备与权限 | 出现必须跨进程的 B 类能力 |
| **LK-4** | 待验证 | 混合协议按能力选择，不把 HTTP+SSE 锁为唯一协议 | 按实测能力与维护成本逐项裁决 |
| **LK-5** | 原则 | 上游同步沿用固定 SHA 与分类审查 | 官方提供稳定 API 与自动迁移工具 |
| **LK-6** | 选择 | 知识/规则/专家按语义分别扩展，不改 system-prompt 核心 | 官方新增专用 seam |
| **LK-7** | 选择 | 仅 `frontend/` 用 monorepo；`backend/` / `runtime/` / `local-host/` 同级独立 | 用户要求统一 workspace 或工具链成本显著变化 |
| **LK-8** | 选择 | Agent 运行期编排在 DSH 插件；业务编排在控制面 | 官方移除 commands/agents seam |
| **LK-9** | 选择 | 前端按来源三层组织：S1 纯依赖 / S2 混合 tarball（`build-overrides/`） / S3 最小内核（`dsh-packages/` 5 项 + `apps/web`）；`packages/` 单向依赖 S3 | 版本对齐成本高于自持源码经 PoC 回退 |
| **LK-10** | 选择 | 白名单仅登记 S3 例外与 S2 `overrides`；workspace 使用两级 glob，`build-overrides/` 不进 workspace | 阶段 1 闭包清单调整 S2/S3 边界 |
| **LK-11** | 待验证 | 生产引擎采用 wheel + 同版本 SDK + 显式 `DSH_HOME`；插件安装链需验证 | 官方提供进程内嵌引擎或验证失败 |
| **LK-12** | 选择 | C1 原样用 wheel；C2 优先复用官方 Provider，仅不足时扩展 | 官方取消 seam 或放弃自定义能力 |
| **LK-13** | 原则 | 不降低当前 DSH-Vue 插件兼容性 | 用户明确接受兼容性退化 |
| **LK-14** | 原则 | 用户设备能力经独立授权的 Local Host 提供 | 产品放弃本地设备场景 |
| **LK-15** | 原则 | 契约三域分离：官方协议 / `backend/contracts` / 设备协议 | 官方停止提供契约生成物 |
| **LK-16** | 原则 | 未通过替代链路验收前不得删除官方实现 | 无 |
| **LK-17** | 原则 | Session Event Log 继续由 DSH 维护 | 官方移除该能力 |
| **LK-18** | 原则 | 四种执行环境与工作区必须显式绑定 | 仅保留单一执行环境 |
| **LK-19** | 原则 | 业务权限与本地执行权限分别校验 | 无 |
| **LK-20** | 原则 | 未验证的技术路线不得锁定为不可逆决策 | 无 |
| **LK-21** | 原则 | 普通前端开发不得依赖完整产品构建或手动管理多进程 | 以 §5.1 命令与触发矩阵验收 |
| **LK-22** | 待验证 | 通道 A / B 必须验证是否共享同一 Runtime；无法共享则 SDK 降级为无头执行器 | 阶段 1 Runtime 所有权 PoC |
| **LK-23** | 待验证 | Local Host 形态（Thin / Full / 混合）由阶段 1 PoC 与绕过审计裁决 | 阶段 1.5 裁决 |
| **LK-24** | 原则 | 审计插件绕过 seam 行为前，不得声称 Remote Provider 覆盖用户电脑能力 | 无 |
| **LK-25** | 选择 | 前端开发期用 npm `@alpha` 锁版本或混合 tarball；**替换单位必须是整组 UI Composition，覆盖粒度必须是浏览器侧 `lib/client.js`** | 官方发布同版本 Vue client bundle 或版本策略变更 |
| **LK-26** | 待验证 | Vue client bundle 与前端壳必须与官方 Host **同版本**（pinned SHA 自建 + overrides），对齐前不得进入生产 | 阶段 1 版本对齐 PoC 消除 4 项残留 |

---

## 8. 状态基线、未验证项与目标指标

### 8.1 已验证的源码与 PoC 事实
- **React 清除**：React runtime 已清除，真正依赖为官方 Node Host `__DSH_BOOT__` 注入。
- **官方分发与包可用性**：官方 wheel 同时打包 `dsh web` 与前端产物；npm `@alpha`（`0.2.3-alpha.4`）包含完整 client 包与自包含 CLI（654 包一次装齐，`dsh web` 可启动）。
- **整组 UI Composition 替换边界**：`cordis.patch.yml` 以整组 row 替换 UI Composition，`PLATFORM_MODULES` 编译进前端壳；生产仓库已具备 95 个无 React 残留的 `__ModuleLoader__` Vue client bundle（58/63 业务 UI 行全覆盖）。
- **混合包形态成立**：因跨版本 Node ABI 冲突（`cordis.FiberState`、`dsh-session/fork`）与部分 host 入口含未降级 `@Remote` 装饰器，生产 Vue 包不可整包覆盖；采用**混合包**（官方 `package.json` + 官方 `lib/index.js` + Vue `lib/client.js`）91 个 + Vue 前端壳 + renderer 后，`dsh web` 启动 `failed to import = 0`，Vue 主界面完整渲染（`PAGE_ERRORS []`、`FAILED_REQUESTS []`）。

### 8.2 未验证项与当前阻塞
- **阻塞项**：
  1. **移除官方 Web Host**：阻塞于 SDK Coverage Audit 与插件兼容性回归（LK-2/LK-16）。
  2. **全局 SSE 替代**：PTY/浏览器控制/插件 RPC 依赖双向通道（LK-4）。
  3. **Runtime 所有权**：双通道是否共享引擎待 PoC（LK-22）。
  4. **Local Host 选型**：Thin/Full 形态待 PoC 与 Capability Bypass Audit（LK-23/24）。
  5. **生产发布门槛**：`0.2.2-rc.4` Vue 构建与 `0.2.3-alpha.4` Host 存在 4 项跨版本残留，待版本对齐 PoC 消除（LK-26）：
     - `ui-sidebar-documentpreview` 的 `client.rolldown-runtime.js` chunk 注册差异；
     - `ui-directory-picker-browse` / `-native` slot 重复注册（须 patch 停用并改用 host 侧 `directory-picker-auto`）；
     - `dsh-client-remote-connection` 缺失 Vue 版；
     - `typert gateway`（`dynamicCordisRunner/*`、`sessionStatus/follow`）RPC 定义撤回。
- **待验证项（阶段 1）**：完整依赖闭包清单（覆盖动态模块/Manifest/资源文件，以及 `client/ui-primitives` 等名称映射核实）、wheel 插件安装与离线升级闭环、单引擎多 Session 内存基线、FastAPI 多 Worker 路由共享、Local Host 安全与断线恢复、`apps/desktop` 打包与全场景回归。

### 8.3 NFR 讨论基准与三基线

需并行维护 **官方 DSH Baseline**、**当前 DSH-Vue Baseline**、**EAP Target Baseline**，以下初始目标值待实测收敛：
- **开发体验**：Vue HMR P95 ≤ 1s；前端修改全量构建 0 次；日常开发启动命令 1 条、手动辅助服务 0 个。
- **运行时与设备**：同局域网本地 RPC / Terminal 额外延迟 P95 ≤ 100ms；Session 持久化事件不丢失；设备权限撤销后立即拒绝新请求；上游升级必须通过兼容性回归，回滚不破坏用户工作区数据。

### 8.4 阶段 1.5 待裁决候选
1. **控制面语言与引擎对接 ADR**：前期可使用 Python（FastAPI）快速完成界面联调与 MVP 验证；生产控制面当前倾向采用 **Spring Boot 4 + JDK 25**。通过 `backend/contracts/` OpenAPI 唯一真源与 `/api/eap/*` 统一前缀保证前端零改动切换；同时后续 ADR 需裁决 **Java 控制面与 DSH 引擎（`dsh --profile sdk`）的衔接方式**：由 Java 调用独立 Python `engine_host` Sidecar，还是由 Java 直接实现 stdio JSON-RPC 协议。
2. **前端入口与基座收敛**：已于 2026-12-23 通过 [frontend-portal-mpa.md](frontend-portal-mpa.md) 定稿：平台基座（`portals/portal` MF Host）+ 可热插拔同栈业务模块（`modules/{website,admin,console,workspace}`，基于 `@module-federation/vite` + `@module-federation/runtime` 支持 Admin 动态替换/升级）+ DSH 工作台（`iframe` 零改动接入）。

---

## 9. 覆盖与状态矩阵

| 架构项 | 对应章节 | 当前状态 |
|---|---|---|
| 分层架构、能力归属、权威状态、事件恢复、交接状态机 | §1, §2, §4.1.1, §4.4, §4.5 | 已设计 |
| 模块边界与来源三层（S1/S2/S3 + C1/C2/D） | §3.1, §3.2 | 已设计；S2 形态待版本对齐 PoC |
| React runtime 移除 | §0 | 已验证（源码核对） |
| 依赖引入与整组 UI Composition 混合覆盖 | §8.1, LK-25 | **已验证（成立）**：91 个混合包 + Vue 壳完整渲染主界面 |
| Vue 构建与 Host 版本对齐 | §8.2, LK-26 | **存在阻塞（生产门槛）**：待阶段 1 版本对齐 PoC |
| 官方 Web Host 移除 / 协议替换 / 插件回归 | §4.2, §4.1, §8.2 | **存在阻塞**：待 SDK 覆盖矩阵与兼容性回归 |
| Runtime 所有权（双通道共享同一引擎） | §4.2.0, LK-22 | **存在阻塞**：待阶段 1 PoC |
| Local Host 形态裁决与能力绕过审计 | §4.5.1, §4.5.2, LK-23/24 | **未验证**：待阶段 1 PoC 与源码审计 |
| 开发体验（`pnpm dev` 等）与构建触发矩阵 | §5.1, LK-21 | 已设计；待 P1-A 落地 |
| 引擎拓扑、七层安全隔离、wheel 部署闭环 | §4.2.1, §4.5, §3.1.1.1 | 已设计；待实测验证 |
