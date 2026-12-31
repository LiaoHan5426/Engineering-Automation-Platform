# 上游持续同步

**运行时版本检查**：DSH 先检查原始插件清单的 `engines.dsh`，没有该字段才检查 DSH peer。`workspace:*` 在 peer 中受支持，`catalog:dsh` 不会被运行时展开。`dsh-packages` 中使用 DSH catalog peer 的覆盖包保留依赖协议，由版本规划同步精确的 `engines.dsh`；这是运行时兼容声明，不是第二套依赖版本来源。所有相关 peer 必须指向同一发布版本。`vp run verify:overrides` 检查投影是否漂移，`vp test run --config vitest.config.ts internal/dsh-overrides/tests/runtime-peers.spec.ts` 使用已安装的官方 app-boot 验证当前及模拟升级后的清单。不要将协议写入 `engines.dsh`，也不要用通配或版本豁免绕过检查。

在 `frontend/` 下运行 `vp run upgrade 0.4.0-rc.1` 预演版本升级（也接受完整 `dsh-v` 标签）。确认差异、备份本地修改并登记迁移策略后，再执行 `vp run upgrade 0.4.0-rc.1 --apply`。预演可能拉取缺失的 Git 标签，但不会切换子模块或写入产品文件。实际导入不是原子操作，失败后需审查工作树；成功只标记新基线为 `pending-review`，不能替代产品验收。

高级入口 `vp run baseline:upgrade --tag dsh-v0.4.0-rc.1` 也默认预演，仍接受显式 `--dry-run`。旧自动化脚本若原先依赖默认写入，必须在确认要导入的步骤追加 `--apply`，不能与 `--dry-run` 同用。

升级版本取自目标提交的 `packages/client/store/package.json`。高级入口的 `--version` 用于核对版本，不可覆盖提交中的版本；只传 `--version` 时核对当前子模块 HEAD。指定 `dsh-v` 发布标签时也会核对标签版本。使用 `--skip-checkout` 并传入 `--tag` 时，HEAD 必须已指向该提交。正式构建前会核对工作树版本，发现不一致时请检查子模块本地改动，不要直接覆盖。

## 升级时先看哪里

在 `frontend/` 操作。预演成功表示已通过当前阻断检查，不表示所有上游功能已经移植。工作区锁已指向目标版本时，零清单变更不代表验证了跨版本升级；用下面的双提交检查和隔离回放复核。

| 问题 | 自动处理与人工审查分界 |
| --- | --- |
| 新增、拆包和改名 | 识别新增公开包及消费关系，包括拆到既有供应包的情况。符合条件的公开 DSH 包加入 catalog，不等于创建本地 Vue 包。`review overlay dependency` 需要比对本地消费方；确认后登记 `splitBatches`。只校验本地覆盖包图中新引入的工作区依赖环，不把 Cordis 注入算作安装边。 |
| 测试新增、变更和移除 | `vp run baseline:overlays 22a53e17 a27af8b2 --check --details` 查看文件分类。明确列入 `testBatches.paths` 的 `.spec.ts` 可推导符合条件的纯类型依赖；混合加载、动态计算路径、私有包和本地替代不走此推导。删除或排除前检查本地断言，不能按 TSX 后缀批量移除。 |
| 上游破坏性调整 | 先处理退役引用、缺失导入、源码偏离和 Web 注册冲突。预检读取目标 Git 的 Cordis 行与客户端源码；未覆盖且未禁用的 React/JSX 行需要审查。不要将禁用插件当成功能迁移。 |
| 旧实现与适配 | 在 `sourceBatches.preserve` 中，普通替换作用于新旧两端；`addedImport`、`addedText` 只适用于上游新增内容；`afterText` 要求两端均唯一命中，但只改目标版本。保留本地变更，不能为通过匹配直接覆盖。 |
| 依赖版本 | `@deepseek-ai/dsh` 及其 `dsh-*` 包使用 `catalog:dsh` 或 `workspace:*`。已知发布对的精确版本可由升级计划修正，范围、标签、错误 catalog 等声明须先处理。Cordis peer 兼容范围不是 DSH 发布版本。 |
| 启动与验收 | `vp run check:fast` 后指定 Chromium 执行 `vp run smoke:web`。历史试写用 `vp run baseline:replay 4e3b1f0c --offline --trial --host`，需要缓存及已审查的迁移输入。完整条件和未覆盖场景见[验收记录](acceptance.md)。 |

### 工具与配置归属

- `internal/dsh-pack` 提供子包构建、客户端分块和开发启动能力；`internal/dsh-overrides` 负责基线迁移、归档、依赖与覆盖验证。前者供多个工作区包直接使用，后者由根命令调度。两者保留独立包入口和依赖，不再复制一套到 `scripts/`；后者仅放独立脚本与受管镜像。
- `upstream-lock.json` 记录基线状态、来源与镜像范围，`migration-manifest.json` 集中管理归档策略、别名、源码、测试、拆包和例外。`source-ownership.json` 是来源记录，不是自动覆盖许可。不要为每次升级新增一份覆盖规则 JSON。
- `pnpm-workspace.yaml` 由包管理器消费，`vue-client.patch.yml` 由 Cordis 消费，不能合并进迁移 JSON。动态注入决定服务装配，不自动等于直接开发依赖；新增链接前检查反向依赖链。

## 按包审查测试变更

在 `frontend/` 运行 `vp run baseline:overlays 22a53e17 a27af8b2 --check` 可只读比较本次升级的两个上游提交，追加 `--details` 查看逐文件差异。双提交简写不接受 `--write`；自动化写入继续使用显式 `--from <旧提交> --tag <新提交>`。`--check` 与 `--write` 互斥，重复、缺值或未知参数均会报错。使用 `--check` 可在已批准范围存在冲突时返回非零退出码，不写入文件。审查完整包的测试变更后，可在 `migration-manifest.json` 顶层加入以下字段（占位符替换为完整 Git 提交 SHA，包路径取本地 `dsh-packages/` 下的相对目录）：

```json
{
  "testBatches": [{ "from": "<旧提交>", "to": "<新提交>", "packages": ["client/example"] }],
  "sourceBatches": [{ "from": "<旧提交>", "to": "<新提交>", "paths": ["client/example/src/import/"] }]
}
```

两个字段可独立使用。`sourceBatches.paths` 仅用于已审查的 `src/` 下单文件或以 `/` 结尾的目录，不接受通配符。批量新增和更新仅覆盖非测试 `.ts`、`.mts`、`.cts` 文件。仍有本地副本的上游删除必须通过 `upgradeDispositions` 逐文件批准。路径无变更或重叠会报错。源码与测试共享导入预检，`--details` 列出缺失模块；导入可解析不代表接口兼容，仍需类型检查和定向测试。测试默认沿用锁文件的 `mirroredTestImports`，逐文件映射优先。

重新预演检查 `approved` 列表。仅该提交对内 `tests/` 下变更的 JS/TS 系列文件参与批量增删改，包括夹具，不含快照和其他资源。已有导入映射的文件仍需在 `upgradeDispositions` 单独登记。遇到本地分歧、待移植 JSX/React 或缺失导入，覆盖写入前会阻断；混合包可改用逐文件审查。确认后给上述命令追加 `--write`，再运行对应测试。该命令也应用同一范围内已批准的非测试变更，不推进验收提交。

混合包可在 `testBatches` 条目中指定 `"paths": ["tests/rpc.client.spec.ts", "tests/import/"]`，按包内精确文件或以 `/` 结尾的目录限制同步范围，不使用通配符。省略该字段才表示整个测试目录。空列表或任一范围在任一所选包中未命中符合条件的变更都会报错。范围只限制批量规则，不取消独立的逐文件批准。先核对固定提交对，再预检新增、修改和删除；本地分歧仍会阻断写入。

混合包的 `testBatches` 可设置 `"additionsOnly": true`，仅批量跟随上游新建的测试与夹具，不接管原有测试的更新或删除；逐文件批准仍然有效。新增路径已有本地改动时仍会报告冲突。Connectors 批次覆盖 `src/import/`、来源类型及 Host 入口。隔离回放使用已安装的包级依赖运行三个新测试文件，不代表独立安装、Vue 文案或整包验收。

**源码适配**：`sourceBatches.preserve` 的键必须是同批 `paths` 明确列出的文件，不能是目录。字符串替换对新旧官方源码各要求唯一匹配，适用于保留 Cordis 枚举适配或已有 Vue 导入。仅在目标版本新增的模块引用可写为 `"@deepseek-ai/dsh-client-ui-context-menu/client": { "addedImport": "@deepseek-ai/dsh-client-ui-context-menu-vue/client" }`。旧版必须没有该模块引用，新版必须恰有一处且原字面量唯一；仅注释含该路径不算导入。仅目标版本新增的非模块字面量可用 `addedText`，要求旧版不存在且新版唯一匹配，不用于替代 `addedImport` 的模块路径检查。例如 CUA 工具注册改用类型导入及 `5 satisfies FiberState.UNLOADING`，因为已安装的 Cordis 擦除了运行时枚举，类型检查仍须核对序号。退役导出预检与覆盖写入共用适配规则。只有本地源码匹配适配后的旧版，预检才会用目标源码检查退役导出；额外本地改动不会自动覆盖。

**历史示例**：从 `22a53e17` 到 `a27af8b2`，Tool 文件菜单新增了 Context Menu 类型导入，同时需要在 `splitBatches.edges` 登记 `@deepseek-ai/dsh-client-ui-tool -> @deepseek-ai/dsh-working-directory`。后者是已有供应包的新开发依赖，按 `catalog:dsh` 引入，不追加客户端注入。导入映射本身不会安装依赖。

混合包可在对应批次对象中显式设置 `"skipReactAdditions": true`，仅跳过上游新增、本地不存在、没有逐文件批准且直接导入已识别 React 模块的测试或夹具。预演会逐项报告 `skip React addition`，这些文件不计入通过数。引用被跳过夹具的测试仍会因缺失导入阻断写入。此开关不跳过已有测试的更新、仅含 JSX 的待审查文件或本地冲突，也不删除已有 Vue 测试。同一提交对的每个包只能登记一次。

**测试依赖**：`splitBatches[].testDependencies` 以本地覆盖包的 `组/包/tests/文件` 为键，值为审查过的 DSH 包名数组。例如 `experimental/cua/tests/progressive-disclosure.spec.ts` 经 `overlayAliases` 映射到上游 `computer-use/cua/tests/progressive-disclosure.spec.ts`。只有对应上游文件的精确导入可以等待安装，安装后仍按本地目录检查。登记依赖不等于批准新增测试，后者还需审核源码行为及配套资源。工具从目标 Git 提交核对直接导入和公开供应包，保留上游依赖区段；上游清单未声明的测试导入只补开发依赖。单独配置测试关系时 `edges` 设为空数组。声明计划不等于已安装，不能据此跳过导入预检；旧包退出与新依赖安装仍需另行验证。

**拆包依赖**：在迁移清单顶层按完整 SHA 对登记 `splitBatches`，`edges` 复制升级预演中 `new runtime dependency` 或 `new browser/dev dependency` 后面的官方包名关系。例如：

```json
{
  "splitBatches": [{
    "from": "<旧提交>", "to": "<新提交>",
    "edges": ["@deepseek-ai/dsh-client-ui-conversation -> @deepseek-ai/dsh-client-commands"],
    "reviewedServices": ["@deepseek-ai/dsh-client-commands"],
    "followClientInject": true
  }]
}
```

仅在确认目标服务无需 React 运行时后，才可用 `reviewedServices` 忽略同批供应包的 `devDependencies.react`，其他 React 依赖检查仍生效。升级预演列出需要修改的消费包，正式升级按目标清单补齐依赖区段，包括同时声明的 peer 与开发依赖。本地覆盖供应包采用实际包名与 `workspace:*`，其他供应包必须在目标 `catalog:dsh` 中。已存在的冲突声明、未识别关系和缺失供应方会阻断。默认不更改浏览器注入。仅当 `followClientInject` 为 `true` 且目标上游清单的 `dsh.client.inject` 已声明该关系，才按本地供应包名追加注入，保留已有顺序；重复或冲突时阻断。此规则不改写源码、删除旧依赖或注册插件，仍需检查 Bundle 装配及真实启动清单。

**固定历史退出实验**：`vp run baseline:replay 4e3b1f0c --offline --reviewed` 只用于该历史提交到 `a27af8b2` 的临时副本，模拟人工审查过的 Workflow Run 消费者迁移。浏览器焦点测试取自当前前端并校验完整 Git blob，内容变化需重新审查。临时安装链接单独移出，调用正式 `aliases` 和 `retire`，确认备份后，在临时副本中迁移 ExecHost 旧工具声明及运行依赖，从固定目标提交取 Host 入口、类型、工作区持久化模块和插件补丁，与当前产品交叉验证后继续预演。此步骤不迁移 Vue 界面，不预填正式依赖计划中的七项导入。退出时整个临时副本连同备份一起清理。默认回放不执行这些变更；不要在真实工程自动确认退役。

**隔离试写**：`vp run baseline:replay 4e3b1f0c --offline --trial` 包含上述固定迁移及两个历史重复依赖声明的等值去重。预演通过后，复制已准备的目标 `dist/npm` 所需归档；仅在副本中从核对 SHA-256 的当前 Session Status 包提取 Vue 客户端和映射，仍运行正式混合包校验。仅在这个固定历史实验中，旧版冻结安装及预检成功后核对原依赖锁 Git blob 并移至临时工程外备份，避免把旧 `file:` 子依赖带入新覆盖配置；试写后复查备份字节。重新解析可能改变非 DSH 间接依赖，不能据此在正式工程直接移除锁文件。对临时克隆执行升级写入，跳过上游重建，安装禁用生命周期脚本。检查失败时导入基线不能推进；实验结束不保留任何临时改动。只对可信历史版本运行，安装成功后会执行该工程的检查命令。

**历史 Host 验证**：`vp run baseline:replay 4e3b1f0c --prefer-offline --trial --host` 仅在隔离试写与 Web 构建通过后运行浏览器测试。需要 Playwright Chromium 或用 `CHROMIUM_EXECUTABLE` 指定可执行文件。启动器从当前审查版本移植隔离 Profile 支持，保留旧版 execa 依赖。测试脚本复制到临时工程执行，不复用当前前端的运行服务器。成功不自动推进正式验收基线。试写通过后、构建 Web 前，回放还会逐个检查并运行 Code Viewer 分包、ExecHost 工作区装配、CUA 渐进披露和 LiveShare 预设、上传、RPC 归属六个测试文件。

**Windows 跨盘缓存**：分别在项目目录和系统临时目录执行 `pnpm store path`；两者可能使用不同的存储目录。历史冻结安装通过只证明旧依赖已缓存。试写安装出现 `ERR_PNPM_TARBALL_SIBLING_FETCH_FAILED` 时，检查后续 `Failed to fetch tarball for` 指出的包及 `snapshot not present in local store` 提示。仅在项目盘安装不能补齐临时盘缓存；确认来源可信后使用上述带 `--prefer-offline --trial --host` 的完整命令，再以 `--offline --trial --host` 独立复验。

**清理退役路径**：在 `frontend/` 执行 `vp exec dsh-overrides aliases <目标提交或标签>`，基线取已接受提交。逐项核对 `internal/tsconfig/base.json` 中的待移除路径后，追加 `--apply <确认值>`。确认值绑定新旧提交和配置前后内容。仅处理已退出且目录未复用的包，要求单一目标指向对应官方或覆盖包源码，保留注释、自定义路径及其他配置。重复声明逐条计数，而升级预检按文件与包名去重。此步骤不清理业务消费者，也不替代整包退出。

**整包退出**：在 `frontend/` 下运行 `vp exec dsh-overrides retire <组/包目录> <目标提交或标签>`。先迁移外部引用，核对当前目录的所有本地修改与未跟踪文件。只有旧基线包名及目录均已退出、未检测到外部消费者且目录无链接时才会打印确认值。复核后追加 `--apply <确认值>`，将完整目录移动到仓库根下 Git 忽略的 `.dsh-retired-*/`，不删除内容。确认值绑定两个提交和本地文件内容，不替代人工审查。安装目录含链接时会拒绝移动。恢复时先确认原目录空缺，再把输出的备份目录移回原路径。普通升级不会自动移动整包。

**完整历史预演**：在 `frontend/` 执行 `vp run baseline:replay 4e3b1f0c`，参数为本仓库旧提交 SHA。命令构建当前工具，在系统临时目录解压旧前端的普通文件、本地共享克隆上游 Git 对象，采用当前迁移策略和锁文件中的目标提交，以旧 gitlink 为基线执行只读预演。校验临时锁文件未变，保留退出码并清理目录。不安装依赖、不执行旧脚本、不做正式升级。`missing-import` 需在安装后复核，不能据此直接批准或删除测试。此历史样本首次预演发现 21 条退役引用、1 个退出包及 9 个文件的导入解析阻断，非当前工作区统计。

**带历史依赖的预演**：`vp run baseline:replay 4e3b1f0c --offline` 在同一临时副本内先执行 `vp install --offline --frozen-lockfile --ignore-scripts`，确认历史依赖锁字节不变后才进入预演。需预先缓存历史版本的完整依赖；`ERR_PNPM_NO_OFFLINE_TARBALL` 表示尚未进入迁移检查，输出只提示一次安装报告的缺包，不是缺失清单。不会自动联网、改写锁或使用主工程的 `node_modules`。不加此参数仍是无安装预演。

如需补缓存，确认历史提交及依赖来源可信后，可显式改用 `vp run baseline:replay 4e3b1f0c --prefer-offline`，允许包管理器联网下载缺失依赖，仍冻结锁文件并禁用生命周期脚本。随后用 `--offline` 复验。安装成功不意味着后续迁移预演通过，见[回放记录](acceptance.md)。

**隔离归档回放**：准备目标版官方 `dist/npm` 后，在 `frontend/` 下用 PowerShell 运行以下命令。参数是本仓库旧版提交，不是子模块 SHA。测试从 Git 读取历史包，仅在临时目录生成归档。`Replay requires reviewed client` 表示旧客户端被拒绝，回放改用当前已审查的客户端；正式升级不会自动绕过该阻断。此实验不包含安装、启动或产品验收。

```powershell
$env:EAP_ARCHIVE_REPLAY = '4e3b1f0c'
try { vp test run --config vitest.config.ts internal/dsh-overrides/tests/archive-replay.spec.ts }
finally { Remove-Item Env:EAP_ARCHIVE_REPLAY }
```

用同一环境变量将上面的测试路径换成 `internal/dsh-overrides/tests`，可同时运行清单、拆包、归档和单包源码／测试回放。只验证 Forge 时使用 `internal/dsh-overrides/tests/forge-replay.spec.ts`。单包回放复用工作区已安装的依赖，不等于从旧锁文件重新安装。

**测试夹具的保留调用方**：批准更新 `tests/` 下已有文件时，预检会比较同包保留文件直接相对导入该夹具前后的 TypeScript 诊断，阻断新增的 TS2305、TS2459、TS2554、TS2724。删除文件时也检查保留的相对引用。显式 `import type` / `export type` 可解析仅有声明的公开导出，运行时引用不能借此放行。检查不覆盖间接转发、参数语义改变或完整工程类型关系。

例如 Forge 的 `removed(branchExists, waiting, overrides)` 变为 `removed(branchExists, overrides)`。旧 Vue 测试会在检查和写入前触发 `retained contract`。先核实调用意图，去掉已退役的第二个参数，再复验恢复期间的按钮状态。回放仅在临时策略中批准该夹具，不向正式迁移清单加入无条件批准。

## 本轮来源

官方仓库：<https://github.com/deepseek-ai/deepseek-harness>。

当前产品基线已对齐官方发布 tag `dsh-v0.4.0-rc.2`（`29eacede0b60be1d4943f53ab40854d55a207ffd`，此前基线为 `dsh-v0.4.0-rc.1` / `a27af8b2726eccfcbdbffc1c79b5100248bb81bc`，共 27 个上游提交；更早基线为 `dsh-v0.3.0-rc.4` / `22a53e17`）。本轮 `0.4.0-rc.1 -> 0.4.0-rc.2` 同步对齐了 101 份工作区清单、全部 9 个 `0.4.0-rc.2` 核心覆盖 tarball 与 `pnpm-lock.yaml`（无新增/删除包、无拆包依赖），并将 13 处上游客户端变更移植至 Vue 实现：`ui-chat`（Turn 末尾分支可用条件收敛为仅缺失 closing 或 `interrupted`）、`ui-conversation`（`--dsh-frame-leading-clearance` 局部复位）、`ui-layout`（`--dsh-windows-sidebar-width` 下移至右侧栏列及 `data-windows-sidebar-collapsed` 标记）、`ui-sidebar`（`.windowsTitlebar` 类替换全局属性选择器）与 `ui-sidebar-right`（`data-sidebar-right-split` 分栏滑出宽度隔离），同时同步更新对应单元测试与快照。此前 `0.4.0-rc.1` 升级已同步 `@deepseek-ai/cordis`（`4.3.0`）、`cordis-plugin-*`（`1.3.0`/`1.4.0`/`1.7.0`）、`cordis-plugin-im-core`（`5.1.0`）、`schemastery`（`3.21.0`），移除 `ui-workflow-run` 等已下线包，迁移 `client-ui-exec-host` 至 `@deepseek-ai/dsh-exec-host-policy` 并在 `vue-client.patch.yml` 禁用 `ui-code-viewer`。

历史参考中 `acceptedUpstreamCommit` 为 `39163dd30f703a79079e2d2446545cff3c453738`（更早基线为 `dsh-v0.3.0-rc.1` / `bb6cdc38`），其生产工作树已经整合候选与 Vue 改动。不能用历史验证记录替代新 frontend 的验证。

网络 Git 操作按用户指定代理执行：

```bash
git -c http.proxy=http://127.0.0.1:10809 fetch <官方远程或URL> <目标SHA>
```

不要擅自改变全局 Git 代理。

## 同步记录

`frontend/upstream-lock.json` 记录来源 SHA、导入与验收状态，并通过 `migrationManifest` 指向迁移策略清单（当前为 `frontend/migration-manifest.json`，路径相对 `frontend/`）。升级工具的版本计划、覆盖同步、依赖差异分析与 tarball 策略共用该入口，不支持越界路径或链接文件。清单集中维护包映射、归档策略、文件处置与镜像检查例外；不在这里重复维护 pnpm 版本目录。

逐文件来源与后续适配指纹是历史证据，分别保留在 `source-ownership.json`、`reviewed-adaptations.json`。其中的旧文件名不代表当前仍需加载这些文件；不得在升级时自动重写历史指纹。文件摘要不是功能验收结果。

策略含义：

- `passthrough`：官方原样文件，不自动接受本地重写。
- `contract`：Slot、Factory、selector 等协议与类型适配。
- `behavior-only`：移植官方功能行为，Vue 源码自主维护。
- `independent`：产品或工程工具自主维护。
- `excluded`：不进入当前产品，必须注明原因。

选择性同步时，记录每批变更的完整目标范围与已同步、跳过、延后、部分移植条目。不能用一个递增 SHA 暗示所有官方 UI 功能均已移植。

## 工作流

1. 从 main 创建 `sync/<目标>`；抓取固定目标，比较上次导入 SHA 与目标 SHA。
2. 按模块归属分类。先分析跨包调用、公开类型和依赖变化，再处理单文件。
3. 官方非 UI 文件直接同步；涉及 Adapter 的签名变化同步更新全部消费者与测试。
4. 审查 React UI 更新，按行为需要移植。纯颜色、圆角或 React 专属修复可以明确不采纳。
5. 运行契约、Replay、真实 Host E2E 和受影响视觉验证；失败与条件跳过分别记录。
6. 审阅完整 VCS diff，更新锁文件和变更台账。只有验收通过才推进 accepted SHA。

## 选择性构建与一键同步（S2 混合覆盖）

针对 S2 依赖产物同名覆盖（`frontend/build-overrides/tarballs/`），已有上游安装环境时可按 `tarballPolicy` 选择性构建。下列命令会更新产物，不是预演：

```bash
cd frontend
# 一键选择性构建 Host 库、打包所需上游包并同步/校验 overrides
vp run tarballs:refresh
# 或指定单个/多个包增量打包并同步
vp run tarballs:refresh --packages=@deepseek-ai/dsh-client-ui-settings
# 同步后刷新本地安装并核对覆盖及远程挂载
vp install
vp run verify:overrides
```

## 回滚与验证边界

回滚以 Git 分支和锁定输入为准，不依赖被修改的工作树。升级实验必须有真实的两个历史 SHA 和非空变更，不能用同一 SHA 的复制或空 diff 宣称验证了升级。

自动分类只能辅助审查，不能证明跨包兼容性。未来官方 API 变化仍可能需要人工适配；本方案不承诺零成本自动升级。

## 本轮已执行的升级实验

已在隔离目录重放官方 Connection recovery-validation 的真实非空差异：`1bd26370ccb21a95b6ea818fa5e83dc54dbdf927` → `1e04fcff354bb69efe52bab238d49f2511fdbdd4`。旧源码在目标官方回归测试下为 9 通过/1 失败；`git apply --check` 后应用实际补丁，10/10 通过。反向应用、原 blob 核对和重新应用后的目标 blob 核对均通过；Vue UI 没有改变。

该实验只验证一个真实非 UI 修复的移植与回滚路径，不代表整个历史提交的其他路径或整版本升级全部兼容。完整记录为 `frontend/tools/upstream-sync/upgrade-drill.json`，原始日志和补丁保存在验收证据归档中。

后续变更分类命令（不联网、不写入上游、不自动接受变更）：

```bash
python frontend/tools/upstream-sync/analyze.py --repo <官方checkout> --from-sha <完整40位SHA> --to-sha <完整40位SHA> --output <报告.json>
python frontend/tools/compatibility-check/verify.py
```

导入记录与已复核本地适配分开保存。`source-ownership.json` 记录最初固定源，`reviewed-adaptations.json` 记录后续源码、资产恢复及工程测试修复的准确指纹和原因；验证器不依赖 dsh-personal。指纹不符时必须审查并登记真实变更，不能仅为了通过检查无条件刷新清单。
