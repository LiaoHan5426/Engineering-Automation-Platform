# 验收与已知边界

## 当前交付

main 工作区已切换为独立 `frontend/`：官方 Node DSH Host / Runtime、原生 Vue Slot Renderer 和单一 Custom UI。`backend/`、`py-backend/` 已移出仓库，用户已完成手工产品验收。

官方输入已对齐发布 tag `dsh-v0.3.0-rc.3`（`181d6850adc0aee018af2e4d66def7f42f23e3be`，此前曾对齐 `dsh-v0.3.0-rc.1` / `bb6cdc38265d7e445b9ae6e18ff025cc918a9b87`）。保留官方包名与路径、Store 实现、RPC、Cordis 和启动协议；Vue/构建适配的来源见 frontend 的 `source-ownership.json`、`reviewed-adaptations.json` 和 `migration-manifest.json`。

## 本轮实际执行

| 状态 | 验证 | 结果 |
| --- | --- | --- |
| passed | main 冻结锁离线安装 | 413 workspace，安装完成；无 reference 依赖/产物链接 |
| passed | `vp -C frontend run build` | 11/11，包括 native、Typert、Host/Client 编译与聚合检查、Host/Desktop/Client Pack、Web；记录 401 个客户端产物 |
| passed | 最终定向单元/契约/构建纯度测试 | 104 文件、1620 项；覆盖 Store、Vue renderer、scope、授权、Factory、布局、聊天、连接账号、Session panel 及客户端 bundle purity |
| passed | main 真实 Host 浏览器回归，按文件取最新结果 | 6 文件、33 项，分批完成；设置、工作区、插件 HMR、排队/停止、草稿切换、Vue Factory/样式/组件释放 |
| passed | 实际独立 Web 产品 | 从 main 的 `frontend/` 启动官方 Host，手工打开主页和设置；无页面未捕获异常；非 fixture 页面 |
| passed | 真实历史增量升级，定向范围 | Connection 修复 `1bd26370...` → `1e04fcff...`；旧源码在目标测试下 9 通过/1 失败，应用真实 Git 差异后 10/10；反向应用和重新应用均核对 Git blob |
| passed | 同步分类 | `39163dd...` → `ca33fd6...` 的 3149 路径已分类；只证明变更分析，不宣称全范围升级兼容 |
| passed | 来源指纹 | `python frontend/tools/compatibility-check/verify.py`；检查原样导入及显式复核适配的指纹、删除状态 |
| passed | VCS 与备份 | main 未切分支；备份分支与原始 tip 一致；dsh-personal 的 Git diff 为空；`git diff --check` 通过 |
| passed | 第三方声明生成与检查 | 经用户再次明确授权，选择性移植 Vue 依赖元数据适配；生成和 `--check` 通过，对应 40 项测试全部通过；随后 Host/Client 聚合类型检查 2/2 通过 |
| passed | 本机跨平台 Session Replay 恢复 | 新增 `session-replay-portable.e2e.ts`，Chromium / WebKit 两项通过；复用官方 read 工具录制，真实读取 3 个文件，覆盖流中刷新、完成后刷新、切换重开、完整持久化事件及 UI 一致性；最后聚合类型检查 2/2 通过 |
| passed | 06 仓库组织与布局改造复验 | 按 `packages/vue-ui/*` 与 `packages/client/ui-renderer-vue` 完成 61 个 UI/Adapter 包迁移与全量引用重写；`vp -C frontend install`（413 workspace）、`vp -C frontend run build`（11/11）、`vp -C frontend run typecheck`（5/5）、`verify-package-paths.ts`（6291 文件）、`verify-client-ui-i18n.ts`（1390 文件）、`verify-package-meta.ts`、`compatibility-check/verify.py`（19943 文件）、`packages/vue-ui`+Adapter 单元测试（150 文件、2701 项）及真实 Host Playwright E2E（`plugin-config.e2e.ts`、`home-whale.e2e.ts`、`session-replay-portable.e2e.ts`，3 文件 19 项）全部通过 |

| passed | `@eap/*` UI 基础包搭建、`catalog` 分组与 `reinstall` 复验 | 从设计仓库移植并裁剪 `layout`、`preferences`、`stores`、`theme`、`ui`、`utils` 至 `frontend/packages/`，新增 `@eap/tsconfig/vue-app.json` 与 `pnpm-workspace.yaml` `catalog:` / `catalogs.dsh:` 分组，并修复 `clean.mjs` + `reinstall`；实测 `pnpm --dir frontend run reinstall` 通过（`clean --del-lock && vp install`），`check:fast`（`tarballs:check`、`verify:overrides`、`check:code` 850 文件格式化 / 436 文件 0 报错、`typecheck`）与 `@eap/ui`（134/134）、`@eap/layout`（11/11）、`@eap/utils`（9/9）、`@eap/preferences`（1/1）单元测试全部通过 |
| passed | `dsh-v0.2.2-rc.5` 基线升级与实端启动复验 | 检出 `deepseek-harness` `dsh-v0.2.2-rc.5`（`9c2670d3`），迁移全部 86 个混合 tarball 并向 `ui-settings-web-search` 移植 `searchAuto` 与 8 语种文案；`tarballs:check`、`verify:overrides`、`check:code`、`typecheck`、`build` 与真实 `dev-web.ts` + Edge Playwright 启动验证通过（`Page errors count: 0`）；`test:unit` 仍存在既有的 48 项 markdown CSS hash 快照失配及 0-test tsx 套件 |
| passed | `dsh-v0.2.2-rc.4` 基线对齐与设置“内置插件”复验 | 检出 `deepseek-harness` `dsh-v0.2.2-rc.4`（`3f321d32`），移植 `ui-settings-plugins` 与 `ui-settings-plugin-inventory` 为 Vue 混合 tarball 并更新 `ui-plugin-manager`；`tarballs:check`（86 tarball）、`verify:overrides`、`vue-tsc -b tsconfig.json`、`build` 与真实 `dev-web.ts` + Edge Playwright 设置弹窗验证通过（显示“内置插件”并渲染 `preset`/`global` 列表，无 `插件管理`，`PAGE_ERRORS: []`） |
| passed | `vite-plus@1.10.0` 升级、全量单测与桌面端启动对齐复验 | 升级 `vite-plus` 至 `1.10.0`（精简 `minimumReleaseAgeExclude` 通配符）、修正 `dsh-pack` CJS `inputOptions.platform`、补齐 `dsh-package-manifest` 本地类型契约与 GFM autolink 非 ASCII 标点补丁、移除 5 个遗留 React/monorepo 测试、对齐 `deepseek-harness` 至 `9c2670d3`（`0.2.2-rc.5`）并新增 `desktop:sync-harness`；`check:fast`（`tarballs:check`、`verify:overrides`、`check:code`、`typecheck`）全部通过，`test:unit`（`vitest.config.ts`）123/123 文件、2417/2417 用例全部通过，`vpr dev:desktop` 正常启动并进入界面 |
| passed | `dsh-v0.3.0-rc.1` 四层覆盖收敛、S2 UI tarball 清理与全量门禁复验 | 完成 62 个 Layer-2 `*-vue` 包收敛（重命名 `ui-renderer-vue`/`ui-layout-vue`/`ui-action-cards-vue`/`ui-settings-account-vue` 并补齐 `bundle/web-app/vue-client.patch.yml`）、全部 20 个 `experimental/*` 包 Vue 化、删除全部 68 个 S2 UI tarball（仅留 9 个核心非 React tarball）、修复 `pack.client.ts` `@Remote` 标准装饰器编译与 90 个工作区包 `peerDependencies` `catalog:dsh` 问题；`check:fast`（`tarballs:check` 9 tarball、`verify:overrides` 90 client 包 / `reactRuntimeLeaks: 0`、`check:code` 877 格式化 / 455 文件 0 error/0 warning、`typecheck` `vue-tsc -b tsconfig.json` 0 errors）、`vp run build`（94/94）、`dev:desktop -- --prepare-only` 及真实 `dsh --profile web` + Playwright Edge 无错启动（0 Host 警告、0 控制台/页面错误、93 `__DSH_BOOT__.entries`、`rootHtmlLen: 32660`）全部通过；`vp test run --config vitest.config.ts` 全量 931 passed / 1 skipped / 140 failed (1072 files)，16,672 passed / 589 failed / 1 expected fail / 26 skipped (17,288 tests)，剩余失败文件与 Windows `EPERM: symlink` 限制已记录于 [vue3-delivery-report.md](docs/vue3-delivery-report.md) |
| passed | 实时 `vpr dev` 浏览器端到端交互复验与预览版说明修复 | 修复 `ui-settings-models` 8 语种预览版说明版本号（`0.2` → `0.3`）、将 `@deepseek-ai/dsh-bundle-web-app-vue` 接入 `DSH_HOME/profiles/web` bundle 层（解决 `--patch` 覆盖与 `dsh-config-editor` Row ID 冲突导致设置无法保存的问题）并同步客户端设置命名空间；实测 `vpr dev` 浏览器端到端验证通过（0 控制台错误、0 HTTP 4xx/5xx；预览版说明可正常保存关闭、插件页/设置页/模型页/插件管理跳转/新会话/侧边栏折叠均正常），随后 `vp run check:fast` 与 `vp run build`（94/94）全绿通过 |
| passed | `dsh-v0.3.0-rc.3` 基线升级、Vite+ `1.11.0` 迁移与依赖/Peer 对齐 | 执行 `vp migrate` 升级 Vite+ 至 `1.11.0`（`vite@8.4.4`）、执行 `vp run baseline:upgrade -- --tag dsh-v0.3.0-rc.3` 升级至 `181d6850ad`（9 个核心 tarball 重打包、`dsh-client-locale` 保留 Vue `lib/client.js`、`dsh-api-gateway` patch 迁移），移植 `ui-approval`/`ui-plugin-manager`/`ui-session-panel`/`ui-user-questions` 上游改动；补齐 `catalogs.dsh`（`cordis@4.2.1`、`cordis-plugin-loader@1.2.1`、`cordis-plugin-include@1.2.1`、`cordis-plugin-group@1.2.1`、`cordis-plugin-timer@1.3.1`、`cordis-plugin-im-core@5.0.2`、`schemastery@3.20.1`）及 `vue@3.5.47`/`@vue/compiler-sfc@3.5.47`/`vue-tsc@3.4.2`/`@vitejs/plugin-vue@6.1.1`/`papaparse@5.7.2`；`pnpm peers check` 0 问题，`vp run check:fast`（`reactRuntimeLeaks: 0`、`check:code` 878/456 0 error、`typecheck` 0 errors）与 `vp run build`（94/94）全绿通过 |

浏览器合并运行最初为 32 通过/1 失败：过期 blank-cache 场景在 HTML load 后、Host 创建响应前就检查派生选中状态。增加真实响应等待及成功断言、保留原状态与 golden 断言后，工作区整套 17/17 通过。上表按各文件最新结果归并，不冒称一次 33/33 的完整运行。

单元测试存在 jsdom 未实现 Canvas 的诊断；Vite+ 有 tsconfig-paths 迁移提示，跨平台包有不适用于 Windows 的安装警告。断言通过不表示日志完全无诊断。

### 目录迁移遗漏修复复验

- 修正 theme/primitives 共享样式、Office XLS fixture、Electron workspace manifest 和动态 preload 的迁移后相对路径；没有修改生产 Runtime 或 golden。
- 发布许可回归测试改用既有 `pnpmCommand()` 定位工作区 pnpm，兼容直接 `vp test` 启动；GNU tar 使用归档所在目录和本地文件名，避免将 Windows 盘符误判为远端主机。Client 聚合显式包含复用的 Node 工程 helper。
- 原 ReviewTab 复合用例拆分为缺失摘要、加载/重试、状态/元数据、完整行数上限四个验收用例；保留全部原断言与 `MAX_RENDERED_LINES + 1` 输入。诊断显示失败来自 jsdom 载体：孤立渲染约 3.1–3.6s（语法高亮约 0.16s），并发争用下可达 6–8s，撞默认 5s；功能截断与 DOM 行数正确，不属于 Vue 语义缺口。对该单测显式使用 15s 载体预算，未改生产 FileDiff、行数上限或断言。
- **passed**：`vp test run --config vitest.config.ts --maxWorkers=2` 覆盖上述 9 文件，9/9 文件、218/218 项通过；`vp test run --config vitest.expected.config.ts apps/cli/tests/dsh-badge.expected.e2e.ts` 1/1 通过；`python tools/compatibility-check/verify.py` 19943 文件通过。

## failed / unverified / skipped

### Badge 快照的平台差异修复

`apps/cli/tests/dsh-badge.expected.e2e.ts` 在 Windows 下复现两个独立问题：官方 sandbox 会注册额外的 ACL 诊断 skill，导致“禁用 badge = 全 catalog 为空”的 POSIX 假设不成立；Windows 资源路径在 JSON 中转义，原始字符串替换未命中。现先完整断言 Windows 的平台目录，再校验启用目录中该精确条目只出现一次，最后仅归一化已验证的平台条目并执行原有两个 badge 快照。资源路径按 JSON 转义格式归一化；没有更新快照正文、禁用生产 skill 或吞掉未知 catalog 差异。

实际复验：`vp -C frontend test run --config vitest.expected.config.ts apps/cli/tests/dsh-badge.expected.e2e.ts`，1 文件/1 项通过（badge 禁用与启用两个快照均匹配）；随后 `vp -C frontend run build:check`，Host/Client 2/2 通过。VS Code Vitest 扩展的弃用警告属于扩展 API 提示，与本次快照不匹配无关，未修改编辑器扩展或设置。


- **failed / 平台限制保留**：历史 `session-replay-reload.e2e.ts` 使用固定 Bash 录制；Windows 官方组成未启用该 Bash 工具，出现 UNKNOWN_TOOL，且实际技能目录包含 Windows 专用技能，完整持久化/aria golden 不一致。本次重新执行 Chromium 场景复现。原测试、录制和 golden 未修改，也未增加 skip。新增本机跨平台测试独立验证恢复行为，不宣称消除了 POSIX 基准差异。
- **unverified**：新数据目录没有配置模型，本轮未调用真实模型供应商。排队/停止等使用显式 keyless Replay；不能将其称为真实模型验收。
- **unverified**：全场景逐像素视觉一致、完整性能/内存基准、其他 OS、Desktop 安装包、全量上游测试矩阵与整版本升级兼容。
- **skipped（设计决定）**：React 专用第三方 UI 插件原样运行；必须另行移植为 Vue，不提供 React Bridge。

## 证据和恢复

当前主界面证据位于 `docs/evidence/frontend-main-home.png`。原 main tip 为 `264b57ceb57a1a5d2b22866aff834647d9459b16`，备份分支 `backup/main-before-dsh-vue-20261208`。原工作区 22 个修改/未跟踪路径的 ZIP 与 binary patch 保存在 `H:/developerTools/ai/Hermes/data/backups/eap-before-dsh-vue-20261208/`，ZIP 完整性检查通过。

旧 frontend、backend、py-backend、docs 及各自本地数据完整保存在 `J:/Code/EAP-before-dsh-vue-20261208/`；没有清库。分支只保护已提交内容，未提交修改应从上述文件备份恢复，不能仅切换分支。

本轮原始执行日志另存于 `docs/evidence/verification.zip`；升级范围与结果在 `frontend/tools/upstream-sync/upgrade-drill.json`。历史 dsh-personal 的记录不是本轮通过证据。

本机 Replay 的复现日志、通过日志及聚合检查日志保存在 `docs/evidence/portable-replay-verification.zip`。新测试不将 POSIX 持久化 golden 强加给 Windows；它保留 replay 完整消费校验，并对本机运行产生的完整事件在持久化读取、刷新及重开前后逐字比较。没有真实模型请求，没有模拟文件工具结果，没有改动生产 Runtime。
