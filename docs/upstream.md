# 上游持续同步

## 本轮来源

官方仓库：<https://github.com/deepseek-ai/deepseek-harness>。

当前产品基线已对齐官方发布 tag `dsh-v0.3.0-rc.1`（`bb6cdc38265d7e445b9ae6e18ff025cc918a9b87`，此前基线为 `dsh-v0.2.2-rc.5` / `9c2670d3bce5275e0d1610272958121af87787bb`）。本轮升级同步了 `@deepseek-ai/cordis`（`4.2.0`）、`cordis-plugin-loader` / `cordis-plugin-group`（`1.2.0`）与全部 84 个覆盖 tarball（移除上游已下线的 `ui-settings-plugins` 与 `ui-settings-plugin-inventory`），将 `ui-slots` 与 `ui-primitives` 拆分为 Host 空入口与 `./client` 浏览器产物，修复 `ui-dockkit` Host 入口、`pack.client.ts` 分包 `deps` 声明，并将 `ui-model-selection` / `ui-settings-models` / `ui-settings-subagent`（`remote.models.catalog()`）及 `ui-directory-picker-browse` / `ui-directory-picker-native`（`directory.browser.*` Factory）对齐 `0.3.0-rc.1` 契约。

历史参考中 `acceptedUpstreamCommit` 为 `39163dd30f703a79079e2d2446545cff3c453738`，其生产工作树已经整合候选与 Vue 改动。不能用历史验证记录替代新 frontend 的验证。

网络 Git 操作按用户指定代理执行：

```bash
git -c http.proxy=http://127.0.0.1:10809 fetch <官方远程或URL> <目标SHA>
```

不要擅自改变全局 Git 代理。

## 同步记录

`frontend/upstream-lock.json` 记录来源 SHA 与实际验收状态；`frontend/migration-manifest.json` 记录每个导入/适配文件的来源、内容摘要、策略和必要改动原因。文件摘要不是功能验收结果。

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

针对 S2 依赖产物同名覆盖（`frontend/build-overrides/tarballs/`），无需每次全量构建上游 398 个包，可使用按需选择性命令：

```bash
cd frontend
# 一键选择性构建 Host 库、打包所需上游包并同步/校验 overrides
vp run tarballs:refresh
# 或指定单个/多个包增量打包并同步
node build-overrides/scripts/prepare-upstream.mjs --selective --skip-install --packages @deepseek-ai/dsh-client-ui-settings-plugins --sync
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
