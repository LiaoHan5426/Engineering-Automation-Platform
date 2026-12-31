# 开发与运行

## 工程约束

产品工程位于 `frontend/`，使用 Vue 3、TypeScript、DSH 官方包结构与 Vite+。保留 `vp` CLI，不替换成独立 Vite、另一套应用脚手架或 React Bridge。Node 最低版本以导入的官方 `frontend/package.json` 为准（当前基准要求 `>=24.9.0`）。

安装/构建/运行从 `frontend/` 开始，不从 dsh-personal 或旧 EAP 服务启动。

## 已验证的工程入口

以下为当前入口。历史构建与未验证项见[验收记录](acceptance.md)。

```bash
cd frontend
vp install --frozen-lockfile
vp run build
vp run dev
```

开发热更新使用 `vp run dev`（或 `pnpm --dir frontend run dev`），它先启动受管 DSH Web Host（`internal/dsh-pack/dev-web.ts`），再启动 `apps/web` 的 Vite+ dev server。不要同时运行两个会写入相同 `lib/` 或 `apps/web/dist/` 的构建任务。

自有门户与同栈业务模块（`portals/portal` + `modules/{website,admin,console,workspace}`）使用 `vp run dev:portal` 并行启动开发服务，使用 `vp run build:portal` 进行独立构建。

`vp run dev:ui` 用于本地模拟登录与 MSW 联调；普通模式不读取模拟身份，不将用户名作为 Bearer Token。正式身份服务尚未接入，受保护页面默认拒绝访问。两种模式都请求 `/api/eap/portal/modules`，不可用时使用本地配置。模块版本切换必须由控制面确认，入口限定为门户或该模块配置的源。测试新版本时使用可区分的版本 URL。

`vp run typecheck` 聚合 `typecheck:dsh` 与 `typecheck:eap` 两个独立工程图。新增门户或模块要同步更新 `tsconfig.eap.json`。定向回归：`vp test run --config vitest.config.ts packages/access/tests packages/portal-runtime/tests portals/portal/tests modules/admin/tests`。

桌面端开发联调使用 `vp run dev:desktop`。启动前检查子模块 HEAD，即使版本号相同也须匹配 `frontend/upstream-lock.json` 的 `importedCommit`。若不一致，先检查本地修改，再显式执行 `vp run desktop:sync-harness` 对齐检出并重建桌面和 Host 产物。待验收期间 `acceptedCommit` 仅作差异审查起点，不能用于回退桌面运行时。

`internal/dsh-pack` 提供客户端构建 API、测试环境和开发启动器；`internal/dsh-overrides` 负责固定提交同步、升级和覆盖校验。两者保留为工作区包，分别由根命令调用，不在 `scripts/` 下再复制一套启动脚本。共享路径和包发现放在 `internal/node-utils`。

S2 混合 tarball 维护（不进入 workspace，通过 `pnpm-workspace.yaml` `overrides` 注入）：
- `vp run tarballs:refresh` / `vp run tarballs:pack-only`：基于 `deepseek-harness/` 按需选择性构建（或跳过重编直接打包）覆盖包并同步 `pnpm-workspace.yaml`，自动保留 Vue `lib/client.js` 与 `staticLinked` manifest。
- `vp run upgrade X.Y.Z`：默认预演；确认后追加 `--apply` 才检出上游、迁移 tarball、安装依赖、执行 `check:fast` 并记录待审查基线。高级入口 `vp run baseline:upgrade --tag dsh-vX.Y.Z` 同样默认预演。
- `vp run check:fast`：并行执行 `tarballs:check`、`verify:overrides`、`check:code` 与 `typecheck`。实际基线以 `frontend/upstream-lock.json` 为准。
- `vp run clean` / `vp run reinstall`：清理 `node_modules` 与构建/测试产物。`reinstall` 调用 `node scripts/clean.mjs --del-lock --install`，会删除锁文件并重新安装；需要保持锁定版本时使用 `vp install --frozen-lockfile`。

包命名与依赖管理：`frontend/packages/*`（含 `@eap/layout`、`@eap/preferences`、`@eap/stores`、`@eap/theme`、`@eap/ui`、`@eap/utils`、`@eap/api-client`、`@eap/transport`）、`frontend/portals/*`、`frontend/modules/*`（含过渡期占位 `frontend/apps/{console,prototype}`）与 `frontend/internal/*` 使用 `@eap/*`（Vue SFC 包继承 `@eap/tsconfig/vue-app.json`）；`frontend/dsh-packages/*` 与 `frontend/apps/web` 作为 S3 最小替代内核保留 `@deepseek-ai/dsh-*` 同名覆盖。公共前端/工具链依赖统一收口到 [pnpm-workspace.yaml](file:///J:/Code/Engineering-Automation-Platform/frontend/pnpm-workspace.yaml) 的默认 `catalog:`，DSH 上游包统一收口到 `catalogs.dsh:`（`catalog:dsh`）。

DSH Host 使用自己的数据目录；`frontend/env/` 已为本地联调默认隔离 `DSH_HOME`（Web 对应 `env/dev.env` → `frontend/.dsh-home/web`，桌面端对应 `env/desktop.env` → `frontend/.dsh-home/desktop`），避免与本机全局 `~/.dsh` 混用。如需本机私有覆写，可创建已被 `.gitignore` 忽略的 `frontend/env/*.local.env` 或显式设置环境变量。模型通过设置页配置，未配置时不能发送真实模型请求。不要把密钥发到聊天或提交到仓库。

## 为什么不能只运行 vp dev apps/web

Web Shell 依赖 Host 注入 `__DSH_BOOT__`、模块清单与启动 readiness。裸 Vite server 没有完整应用上下文，官方 Shell 会拒绝该启动方式。使用 `vp` 执行工程脚本与使用 DSH Host 并不冲突。

## 代码与状态

- 非 UI 包按官方原样维护，修改前检查来源清单与跨包消费者。
- Vue Adapter 层拥有订阅和生命周期；业务组件不能自行建立 Session/RPC 镜像。
- UI 保留官方 CSS Modules、token 和 locale。初版不同时迁移 Tailwind、Sass 或组件库。
- UI 专用状态与官方业务状态分开；不要通过 EAP API 补齐 DSH 服务。
- React 专用 UI 插件不允许通过兼容桥接进入产品；先移植或明确不支持。
- 不把凭据写入源代码、测试 fixture、日志或文档；不擅自读取旧环境配置。

## 验证层次

首先运行修改包的测试与类型检查，再验证装配后的真实 Host。Adapter 改动至少覆盖 source 变更、selector equality、scope 切换、动态注册/卸载和错误边界。UI 改动覆盖可见交互、焦点/草稿保护和相应 Replay 场景。

报告分为 passed、failed、skipped、unverified；条件跳过不是通过。完整命令与结果登记到验收记录，不复用历史完成状态。

源码来源验证：从仓库根运行 `python frontend/tools/compatibility-check/verify.py`。工具只依赖当前 frontend 的清单和源码，不依赖 dsh-personal 或上游 checkout。

浏览器测试使用 Playwright。`PLAYWRIGHT_BROWSERS_PATH` 必须指向实际包含所需版本的目录；本机现有浏览器位于 `C:/Users/LH/AppData/Local/ms-playwright`，原环境变量指向的 `.cache/ms-playwright` 未包含 Chromium。本轮只在测试命令上覆写路径，没有修改全局环境。
