# frontend/build-overrides

S2 混合产物区（不进入 pnpm workspace）：
- `tarballs/`：pinned SHA 混合 tarball（官方 `package.json` + 官方 `lib/index.js` + Vue `lib/client.js`，当前共 86 个，已对齐 `dsh-v0.2.2-rc.5`）
- `vue-frontend/`：S3 Web 壳构建产物（`dsh-web-frontend`）
- `scripts/`：
  - `prepare-upstream.mjs`：构建并打包 `deepseek-harness/dist/npm/`；支持 `--selective`、`--packages <a,b>`、`--pack-only`、`--sync`、`--install` 按需增量刷新
  - `sync-tarballs.mjs`：同步 `RUNTIME_ALIGNMENT_PACKAGES`（默认保留已有 Vue `lib/client.js` 与 `staticLinked` / `dsh-client-modules` 产物，可传 `--force-runtime` 强制覆盖）、修复 `@Remote` 并更新/校验 `pnpm-workspace.yaml` overrides
  - `upgrade-baseline.mjs`：一键基线升级（检出 tag、提示上游 `src/client/` 变更、并发迁移 tarball、更新 `upstream-lock.json`、清理 `.pnpm` 缓存并运行 `check:fast`）
  - `run-parallel.mjs`：并行执行多条命令并流式聚合输出
  - `clean.mjs`：并发清理 `node_modules`、构建/测试产物与可选 `pnpm-lock.yaml`（`--del-lock`），支持 Windows `EBUSY` 锁回退与 `--dry-run`
  - `verify-overrides.mjs`：校验 `frontend/package.json`、`upstream-lock.json` 与 `tarballs/` 对齐状态，并扫描所有 S2 tarball 的 `lib/client.js`，禁止与 `dsh-api-remotes` 等包重复挂载同一 Typert remote endpoint（`ctx.remote.$mount(...)`）

> 规则：当上游将某个插件的 remote 挂载收口到 `@deepseek-ai/dsh-api-remotes` 后，S2 tarball 中保留的旧版 Vue `lib/client.js` 必须同步移除 `ctx.remote.$mount(...)` 并改为在 `inject` 中声明对应的 `remote.<namespace>`，修改后运行 `vp install` 与 `vp run check:fast`。

常用命令（在 `frontend/` 下执行）：
- `vp run tarballs:refresh` / `vp run tarballs:pack-only`：一键选择性构建（或仅重打包）并同步 overrides
- `vp run baseline:upgrade -- --tag dsh-vX.Y.Z`：一键升级对齐新上游版本
- `vp run check:fast`：并行执行 `tarballs:check`、`verify:overrides`、`check:code` 与 `typecheck`
- `vp run clean` / `vp run reinstall`：清理产物或清理后重新全量安装依赖
