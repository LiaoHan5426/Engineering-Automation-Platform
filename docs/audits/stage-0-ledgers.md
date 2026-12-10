# 阶段 0 基线台账（来源三层台账 & 决策锁台账）

> 基线 SHA：`ca33fd6843b205e279c7ccb6cb73a472c78f5760`（`frontend/upstream-lock.json`），当前产品版本 `0.2.2-rc.4`。

## 1. SDK 与 Runtime Wheel 版本锁

- `frontend/python/sdk/pyproject.toml`: `deepseek-harness-sdk == 0.0.0.dev0`，显式依赖 `deepseek-harness-runtime-bin==0.0.0.dev0`（`[tool.uv.sources]` 指向 `../sdk-runtime`）。
- `frontend/python/sdk-runtime/pyproject.toml`: `deepseek-harness-runtime-bin == 0.0.0.dev0`。
- 平台支持：Linux x64/arm64、macOS x64/arm64、Windows x64（无 Windows arm64）。
- 运行时约束：`engine_host` 必须显式设置非空 `DSH_HOME`，不得静默回退 `~/.dsh`。

## 2. 来源三层与引擎分类基线

| 类别 | 源码位置 | 阶段 0 状态 | 目标形态 |
|---|---|---|---|
| **S1 · 纯依赖引入** | `frontend/packages/{host,api,client/store,client/connection,client/modules,...}` | 保留在 `frontend/packages/`，不删移 | 锁版本 npm `@alpha` / pinned SHA tarball |
| **S2 · 依赖产物覆盖** | `frontend/packages/vue-ui/*`（除 `primitives`）及部分带 `dsh.client` 的包 | 保留在 `frontend/packages/`，由 Stage 1A 闭包审计生成精确清单 | `frontend/build-overrides/tarballs/` 混合包（仅替换 `lib/client.js`） |
| **S3 · 自持源码内核** | `apps/web`, `packages/client/{ui-renderer-vue,ui-slots,ui-vue}`, `packages/vue-ui/primitives` | 保留在原位，`frontend/dsh-packages/` 已建骨架 | 迁入 `frontend/dsh-packages/` + `apps/web` |
| **B · 产品自主包** | `frontend/packages/{transport,api-client}` | 已建骨架，暂未纳入 `pnpm-workspace.yaml` | `independent` 包，单向依赖 S3 |
| **C1 · 引擎内聚** | `core/*`, `session*`, `subagent`, `host`, `api`, `sdk`, `boot`, `bundle`, `preset`, ... | 保留在 `frontend/packages/` | 消费 runtime wheel，零修改 |
| **C2 · 可扩展 seam** | `llm`, `mcp`, `fs`, `shell`, `sandbox`, `credentials`, `storage`, `deliverables`, `commands`, ... | 保留在 `frontend/packages/` | wheel 默认 + `runtime/plugins/` 按需扩展 |

## 3. 决策锁台账（Decision Lock Ledger）

| 锁 | 类型 | 决策摘要 | 当前状态 | 关联验证 |
|---|---|---|---|---|
| **LK-1** | 原则 | 引擎保留官方 Node/TS 核心，不重写 | 生效 | — |
| **LK-2** | 待验证 | 默认保留官方 Web Host/RPC（通道 A）；SDK 通道（B）经覆盖矩阵验证后才可替换 | 待 Stage 1A 覆盖矩阵 | `stage-1a-sdk-coverage.md` |
| **LK-3** | 原则 | 控制面拥有 D 类权威状态及引擎监管、路由、事件转发、设备与权限 | 生效 | — |
| **LK-4** | 待验证 | 混合协议按能力选择，不把 HTTP+SSE 锁为唯一协议 | 待 Stage 1A/1.5 | — |
| **LK-5** | 原则 | 上游同步沿用固定 SHA 与分类审查 | 生效 | `frontend/upstream-lock.json` |
| **LK-6** | 选择 | 知识/规则/专家按语义分别扩展，不改 system-prompt 核心 | 生效 | — |
| **LK-7** | 选择 | 仅 `frontend/` 用 monorepo；`backend/` / `runtime/` / `local-host/` 同级独立 | 生效 | — |
| **LK-8** | 选择 | Agent 运行期编排在 DSH 插件；业务编排在控制面 | 生效 | — |
| **LK-9** | 选择 | 前端按来源三层组织（S1/S2/S3）；`packages/` 单向依赖 S3 | 待 Stage 1A 闭包清单 | `stage-1a-frontend-closure.json` |
| **LK-10** | 选择 | 白名单登记 S3 与 S2 `overrides`；workspace 两级 glob，`build-overrides/` 不进 workspace | 生效 | — |
| **LK-11** | 待验证 | 生产引擎采用 wheel + 同版本 SDK + 显式 `DSH_HOME` | 待 Stage 1A wheel 评估 | — |
| **LK-12** | 选择 | C1 原样用 wheel；C2 优先复用官方 Provider，仅不足时扩展 | 生效 | — |
| **LK-13** | 原则 | 不降低当前 DSH-Vue 插件兼容性 | 生效 | — |
| **LK-14** | 原则 | 用户设备能力经独立授权的 Local Host 提供 | 生效 | — |
| **LK-15** | 原则 | 契约三域分离：官方协议 / `backend/contracts` / 设备协议 | 生效 | — |
| **LK-16** | 原则 | 未通过替代链路验收前不得删除官方实现 | 生效 | — |
| **LK-17** | 原则 | Session Event Log 继续由 DSH 维护 | 生效 | — |
| **LK-18** | 原则 | 四种执行环境与工作区必须显式绑定 | 生效 | — |
| **LK-19** | 原则 | 业务权限与本地执行权限分别校验 | 生效 | — |
| **LK-20** | 原则 | 未验证的技术路线不得锁定为不可逆决策 | 生效 | — |
| **LK-21** | 原则 | 普通前端开发不得依赖完整产品构建或手动管理多进程 | 待 Stage 1B PoC 验证 | `apps/web/tests/vite-dev-host.e2e.ts` |
| **LK-22** | 待验证 | 通道 A / B 必须验证是否共享同一 Runtime | 待 Stage 1B PoC 验证 | — |
| **LK-23** | 待验证 | Local Host 形态（Thin / Full / 混合）由阶段 1 PoC 与绕过审计裁决 | 待 Stage 1A/1.5 | `stage-1a-capability-bypass.md` |
| **LK-24** | 原则 | 审计插件绕过 seam 行为前，不得声称 Remote Provider 覆盖用户电脑能力 | 待 Stage 1A 审计 | `stage-1a-capability-bypass.md` |
| **LK-25** | 选择 | 替换单位为整组 UI Composition，覆盖粒度为浏览器侧 `lib/client.js` | 已验证基线 | — |
| **LK-26** | 待验证 | Vue client bundle 与前端壳必须与官方 Host 同版本，消除 4 项残留 | 待 Stage 1A 对齐核查 | — |
