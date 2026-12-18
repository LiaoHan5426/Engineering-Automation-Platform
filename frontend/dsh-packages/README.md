# frontend/dsh-packages

S3 Vue workspace 覆盖包目录（分层覆盖规范见 [docs/architecture.md](../../docs/architecture.md)）：

- **Runtime / Adapter / 共享模块身份**：
  - `client/ui-vue`（`@deepseek-ai/dsh-client-ui-vue`，同 Row ID 替换 `ui-react`）
  - `client/ui-renderer-vue`（Vue Slot Renderer）
  - `client/ui-slots`（`@deepseek-ai/dsh-client-ui-slots`，共享模块身份同名覆盖）
  - `vue-ui/primitives`（`@deepseek-ai/dsh-client-ui-primitives`，共享模块身份同名覆盖）
  - `client/ui-dockkit`（`@deepseek-ai/dsh-client-ui-dockkit`，共享模块身份同名覆盖）
  - `client/web`（`@deepseek-ai/dsh-client-web`，Web Shell 共享模块表）
- **已迁出的功能 UI / 连接包**：
  - `client/ui-layout`（P0 三栏框架与 `ctx.layout` 服务）
  - `client/remote-connection`
  - `client/ui-settings-account`
  - `client/ui-action-cards`
  - `client/ui-plugin-recommendations`（`@deepseek-ai/dsh-client-ui-plugin-recommendations-vue`，同 Row ID 替换）
