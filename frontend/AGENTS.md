# Frontend guidance — native DSH Vue

本目录是完整 DSH 产品工程：官方 Node Host / Runtime 与单一 Vue Custom UI。不要从旧 EAP backend、py-backend、dsh-personal 加载源码、依赖或产物。根仓库 `docs/` 是当前产品架构依据。

## 模块归属

- Core、Host、Cordis、RPC、Connection、Store 引擎使用固定官方实现；修改必须核对 `upstream-lock.json`、`migration-manifest.json` 与逐文件 `source-ownership.json`。
- `dsh-packages/client/ui-slots` 保留注册/选择协议并适配 Vue 类型；`dsh-packages/client/ui-renderer-vue` 拥有 Vue 挂载、Slot / Factory 生命周期、错误隔离与标准席位绑定。
- `dsh-packages/client/ui-vue`（并由 `dsh-packages/vue-ui/primitives/src/vue-observable.ts` 兼容再导出）拥有外部快照订阅。组件只消费派生 props / 官方 Store，不重建 Session、Workspace 或远程调用状态。
- `dsh-packages/vue-ui/` 和客户端插件承载正式 DSH Vue UI。`.tsx` 可以使用 Vue render function，不能仅按后缀判断为 React。
- `portals/portal` 通过 `packages/portal-runtime` 加载 `modules/*`；DSH 工作台仅以 iframe 接入，MF 不引入 DSH 内核。新增 EAP 应用需加入 `tsconfig.eap.json`。
- 不恢复被替换的 React 文件、React Runtime、React Bridge、Reference Edition 或旧 EAP shim。第三方 React UI 插件先移植再启用。
- 官方包名与路径尽量不改；保留 CSS Modules、语义 token、typed locale 及官方主要交互。

## 工具与验证

- 保留 Vite+ CLI。安装 `vp install --frozen-lockfile`；DSH 构建 `vp run build`；门户构建 `vp run build:portal`；聚合 `vp run check:fast`；测试 `vp test run --config vitest.config.ts <定向路径>`。
- Web 必须通过官方 Host 启动：`vp run dev`。裸 Vite 不具备 Host 注入的启动清单，不是可用产品。自有门户使用 `vp run dev:portal`，模拟身份仅限 `vp run dev:ui`。
- 不并发运行会写同一 lib/dist 的构建任务。源码和产物解析分开，测试不得意外载入旧 lib 副本。
- 保留 scope 切换、草稿、取消、重连、审批、Slot 授权、Factory Store 身份与销毁的断言。不能删测试或补回 React 依赖让迁移构建变绿。
- `tools/upstream-sync/analyze.py` 只分析固定 SHA 差异，不自动合并，也不推进已接受 SHA。分析通过不等于升级验收通过。
- 不读取或输出凭据，不覆盖本地改动，不擅自 commit/push。只报告实际执行的 passed / failed / skipped / unverified。
