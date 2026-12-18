# DSH Vue 3 完整覆盖实施交付报告

- **官方基线版本**：`dsh-v0.3.0-rc.3`（已从 `dsh-v0.3.0-rc.1` 升级）
- **官方仓库**：https://github.com/deepseek-ai/deepseek-harness
- **基线提交**：`181d6850adc0aee018af2e4d66def7f42f23e3be`

## 1. 四层覆盖架构与收敛结果

1. **Layer 1（同名包覆盖 — `PLATFORM_MODULES`）**：
   - `@deepseek-ai/dsh-client-ui-slots`（[ui-slots](file:///j:/Code/Engineering-Automation-Platform/frontend/dsh-packages/client/ui-slots/package.json)）
   - `@deepseek-ai/dsh-client-ui-primitives`（[primitives](file:///j:/Code/Engineering-Automation-Platform/frontend/dsh-packages/vue-ui/primitives/package.json)）
   - `@deepseek-ai/dsh-client-ui-dockkit`（[ui-dockkit](file:///j:/Code/Engineering-Automation-Platform/frontend/dsh-packages/client/ui-dockkit/package.json)）
2. **Layer 2（同 Row ID + 独立 `*-vue` 包名，62 个内置/扩展 UI 与运行时提供者）**：
   - 已全部迁入 `frontend/dsh-packages/` 并统一使用 `@deepseek-ai/*-vue` 独立包名（含最终重命名的 `ui-renderer-vue`、`ui-layout-vue`、`ui-action-cards-vue`、`ui-settings-account-vue`）。
   - 收敛生成 [vue-client.patch.yml](file:///j:/Code/Engineering-Automation-Platform/frontend/dsh-packages/bundle/web-app/vue-client.patch.yml)（共 62 组 `disabled: true` + `- insert:` 替换行，保留 `ui-sidebar-browser` 的 `desktop` 条件禁用表达式），同步更新 [dev-web-host.patch.yml](file:///j:/Code/Engineering-Automation-Platform/frontend/internal/dsh-pack/dev-web-host.patch.yml)、[dev-desktop.ts](file:///j:/Code/Engineering-Automation-Platform/frontend/internal/dsh-pack/src/dev-desktop.ts) 与 [boot-client.ts](file:///j:/Code/Engineering-Automation-Platform/frontend/dsh-packages/client/web/src/boot-client.ts) 的 `requiredClientEntryNames`。
3. **Layer 3（最小兼容性适配）**：
   - 全部 20 个 `dsh-packages/experimental/*` 可选/实验包完成 Vue 3 `h(...)` 移植与 `stub` 构建，并同步 `client/web`、`apps/web`、`internal/dsh-pack`（新增 `standardDecoratorPlugin()` 编译 `@Remote` 标准装饰器）、`dsh-packages/test-support/client-runtime`（补齐 `StaticUiResponsive` 与 `themeSnapshot`）及 `vitest.config.ts`（`dshClientBundleBridge` 传递 `lib/client.js` 加载、`dshTestImportMetaUrlPlugin`、`client`/`host` 双环境分离）。
4. **Layer 4（官方原样复用 & S2 混合 tarball 清理）**：
   - 已从 `frontend/build-overrides/tarballs/` 删除全部 **68 个** 历史 S2 UI 混合 tarball，仅保留 **9 个**核心/非 React 上游 tarball（`dsh-api-gateway`、`dsh-api-remotes`、`dsh-client-locale`、`dsh-client-modules`、`dsh-client-store`、`dsh-client-ui-session-status`、`dsh-client-ui-settings`、`dsh-package-manifest`、`dsh-typert-registry`）。
   - 修复了所有 90 个工作区 `package.json` 中 `peerDependencies` 残留 `"catalog:dsh"` 导致的 `dsh` Host 兼容性拦截问题。

## 2. React 依赖审计与构建结果

- `vp run check:fast`：**passed**（`tarballs:check` 9 tarball、`verify:overrides` 90 client 包 / `reactRuntimeLeaks: 0`、`check:code` 877 格式化 / 455 文件 0 warnings 0 lint errors、`typecheck` `vue-tsc -b tsconfig.json` 0 errors）。
- `vp run -r stub`：**passed**（93/93 工作区包构建成功）。
- `vp run build`：**passed**（94/94，含 `@deepseek-ai/dsh-web-frontend` 生产构建 `apps/web/dist`）。

## 3. 真实 Host 与集成验证报告

- **真实 Web Host + 浏览器端到端交互联调（`vpr dev`）**：
  - 将 `@deepseek-ai/dsh-bundle-web-app-vue` 接入 profile bundle 层（位于 `cordis.patch.yml` 之前），`vue-client.patch.yml` 使用工作区包名并保持 `effective` 中 Row ID 唯一，同步修复 `ui-settings-models` 8 语种预览版说明文案（`0.2` → `0.3`）与客户端设置命名空间。
  - 实测启动 `vpr dev`（`dsh-pack dev`）：Host 启动 **0 警告**，浏览器 **0 Console Errors**、**0 HTTP 4xx/5xx**。
  - 交互验证全部通过：预览版说明显示 `0.3` 并点击「继续」成功持久化关闭（`POST /api/settings/mutate` `ok: true`）；「插件」页正常加载内置插件配置与实验性插件；「设置」弹窗正常渲染通用设置、模型与「插件管理」入口并可跳转；「新会话」与侧边栏折叠/展开正常。
- **桌面端 / 依赖与基线升级验证**：
  - 已升级至官方 `dsh-v0.3.0-rc.3`（`181d6850ad`），同步 9 个核心 tarball、移植 `ui-approval`（自动拒绝倒计时）、`ui-plugin-manager`（`plugins.item.control` 与 `openItem`）、`ui-session-panel` 与 `ui-user-questions`（`autoReject` / `watchTimeout`）源码变更，完成 Vite+ `1.11.0`（`vp migrate`）升级；`pnpm peers check` 0 问题，`vp run check:fast` 与 `vp run build`（94/94）全绿通过。
  - `vp run dev:desktop -- --prepare-only`：**passed**（已同步全量 `vue-client.patch.yml` 至 `profiles/desktop/cordis.patch.yml`）。

## 4. 单元测试与类型检查现状（未解决问题清单）

- **全量类型检查（`vp run typecheck` / `vue-tsc -b tsconfig.json`）**：**passed**（0 errors，已纳入 `check:fast` 全绿）。
- **全量单元测试（`vp test run --config vitest.config.ts`）**：
  - 最新全量运行（包含 `client` jsdom 与 `host` node 双项目）：**931 passed | 1 skipped | 140 failed (1072 files)**，**16,672 passed | 589 failed | 1 expected fail | 26 skipped (17,288 tests)**（相较前轮 838/1074 文件、15,225/15,957 用例显著收敛）。
  - 本轮新增全绿验证包：完整 `webApp` 装配与 `test-support/client-runtime`、`ui-goal`、`ui-jobs`、`ui-layout`、`ui-plan`、`ui-plugin-manager`（补齐 `PluginsSettingsLink` 与 `settings.section`）、`ui-reference`、`ui-schedule`、`ui-subagent`、`ui-trajectory`、`ui-settings-models`（`components` 148/148、`model-order` 31/31）、`ui-workspace`（`Toast.tsx` 补齐 `message`/`kind`/`tone`/`count` props 与 `localStorage` 隔离）、`ui-session-panel`、`experimental/client-ui-voice-input`、`experimental/timeline`（`card`/`dock`/`progress` 修复 `@deepseek-ai/dsh-client-ui-primitives/client` 导入）。
  - **剩余失败分布**：`experimental/client-ui-forge`（23 文件）、`experimental/liveshare`（23 文件，含 Windows 无符号链接权限 `EPERM: symlink`）、`experimental/inspector`（15 文件）、`client/ui-tool`（12 文件）、`client/ui-sidebar-documentpreview`（7 文件，含 `luckysheet-preview:assets`）、`experimental/cua`（6 文件）、`client/ui-chat`（5 文件）、`client/ui-conversation`（5 文件）、`experimental/session-inspector`（5 文件）、`extensions/*`（5 文件）及零星待对齐单测。
- **E2E / Desktop 交互验收**：
  - 真实 Host 无密钥 Web 启动与 DOM 渲染已通过；含模型密钥的端到端对话回归（`smoke-real.e2e.ts`）及 `dev:desktop` 窗口人工交互尚未在本轮无密钥环境中执行。

## 5. 交付物索引

- 全量覆盖台账：[vue3-coverage-ledger.md](file:///j:/Code/Engineering-Automation-Platform/docs/vue3-coverage-ledger.md)
- 验收状态记录：[acceptance.md](file:///j:/Code/Engineering-Automation-Platform/docs/acceptance.md)
- Layer-2 组合补丁：[vue-client.patch.yml](file:///j:/Code/Engineering-Automation-Platform/frontend/dsh-packages/bundle/web-app/vue-client.patch.yml)
