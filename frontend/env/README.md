# frontend/env

本地开发与联调环境配置目录（UTF-8 无 BOM，禁止提交任何真实凭据或 API Key）：

- `dev.env`：`vp run dev` / `vpr dev`（Web 联调）默认环境变量。
- `desktop.env`：`vp run dev:desktop` / `vpr dev:desktop`（Electron 桌面端联调）默认环境变量。
- `*.local.env`：本机私有覆写（已被 `.gitignore` 忽略），优先级高于同名 `*.env`；终端中显式传入的 `process.env` 优先级最高。

相对路径的 `DSH_HOME` 与 `DSH_DESKTOP_USER_DATA_DIR` 会自动相对于 `frontend/` 解析，默认写入 `frontend/.dsh-home/`（已加入 `.gitignore`），避免与本机全局 `~/.dsh` 混用。
