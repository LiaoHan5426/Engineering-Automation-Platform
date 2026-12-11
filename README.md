# DSH Vue

基于 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的单一 Vue Custom UI：保留官方 Runtime、数据层、RPC、Cordis 与 Host，通过 Vue Adapter 适配 Slot、Factory、订阅和组件生命周期。

初版对齐固定 DSH 基准的 UI 与主要交互；之后自主演进正式 Vue 源码，按模块归属持续同步上游。保留 Vite+ CLI，不引入 React Bridge 或第二套 Reference Edition。

## 工程与文档

- `frontend/`：独立 DSH Vue 产品工程，保留官方包名与模块路径。
- `docs/`：按新方案重写的架构、开发、同步与验收文档。
- `dsh-personal/`：只读历史参考，不作为产品运行依赖。
- `scripts/dsh-vue-import/`：可审计的固定源导入工具。

旧 EAP `backend/`、`py-backend/` 已从 main 工作区移除；原目录、旧 frontend 和原 docs 完整保存在仓库外备份，没有清库。

参见[开发入口](docs/development.md)、[架构与模块归属](docs/architecture.md)、[持续同步](docs/upstream.md)及[实际验收状态](docs/acceptance.md)。main 完整构建 11/11、最终定向单测 1620 项通过，真实 Host 交互已验证；全场景视觉、真实模型与平台覆盖的边界单独记录，不将定向通过扩大为全量验收。

## 备份与来源

原 main 已备份为 `backup/main-before-dsh-vue-20261208`；原有未提交改动另有独立文件备份。当前产品工程对齐官方 `dsh-v0.2.2-rc.4`（`3f321d32bfe382212a8ed8785c1d47a5a300aa23`），Vue UI / Adapter 只选择性移植已核对的参考实现，不整仓复制 Personal 定制。

官方 DSH 源码遵循其随附 MIT 许可与第三方 notices；本仓库既有代码的许可见根 LICENSE。不得丢弃导入代码的来源与许可声明。
