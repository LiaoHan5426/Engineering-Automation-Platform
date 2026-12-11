# frontend/build-overrides

S2 混合产物区（不进入 pnpm workspace）：
- `tarballs/`：pinned SHA 混合 tarball（官方 `package.json` + 官方 `lib/index.js` + Vue `lib/client.js`，当前共 86 个，含 `dsh-v0.2.2-rc.4` 的 `ui-settings-plugins` 与 `ui-settings-plugin-inventory`）
- `vue-frontend/`：S3 Web 壳构建产物（`dsh-web-frontend`）
- `scripts/`：
  - `prepare-upstream.mjs`：构建并打包 `deepseek-harness/dist/npm/`；支持 `--selective`、`--packages <a,b>`、`--sync`、`--install` 按需增量刷新
  - `sync-tarballs.mjs`：同步 `RUNTIME_ALIGNMENT_PACKAGES`、修复 `@Remote` 并更新/校验 `pnpm-workspace.yaml` overrides
  - `verify-overrides.mjs`：校验 `frontend/package.json`、`upstream-lock.json` 与 `tarballs/` 对齐状态

常用命令（在 `frontend/` 下执行）：
- `vp run tarballs:refresh`：一键选择性构建并同步 overrides
- `vp run tarballs:check` / `vp run verify:overrides`：校验 tarball 与锁文件一致性
