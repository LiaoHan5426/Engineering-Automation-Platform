# 架构与模块归属

## 产品目标

初版 Vue UI 对齐固定 DSH 基准的主要视觉与交互：聊天、工作区、设置、插件和侧栏。之后允许自主调整界面，跟随上游的数据、运行时与协议，不要求长期逐文件或逐像素一致。

唯一生产路径为：DSH CLI/profile → 官方 Node Host → 注入启动清单的 Web Shell → Cordis 客户端插件 → Vue Slot Renderer → Vue UI。不能使用独立 Vite 空壳、静态演示或旧 EAP API 网关替代这条路径。

## 三层职责

| 层 | 实际路径 | 策略 |
| --- | --- | --- |
| 官方运行时 | `frontend/packages/core/`、`api/`、`host/`、`boot/`、其余服务与 `vendor/` | 固定官方 SHA 导入；业务实现尽量逐字节保持 |
| 数据与通信 | `frontend/packages/client/connection/`、`store/`、`modules/` | 保留数据来源、RPC 与模块加载语义；不得替换为 UI 私有 Store |
| Vue Adapter | `frontend/packages/client/ui-slots/`、`ui-renderer-vue/`、`packages/vue-ui/primitives/src/vue-observable.ts` | 保留官方注册/选择协议，替换组件类型、订阅绑定和生命周期 |
| Custom UI | `frontend/packages/vue-ui/`（`primitives/`、`theme/`、`layout/`、`chat/`、`workspace/`、`settings/`、`plugins/`）及跨领域插件的 `src/client/` | 选择性移植已核对的原生 Vue 实现；后续自主维护 |
| Web Shell | `frontend/apps/web/`、`packages/client/web/` | 官方启动顺序，Vue 共享模块身份 |
| 工程工具 | `frontend/scripts/`、各包 `vite.config.ts` | 保留 Vite+ CLI 和 Pack；构建改动单独登记 |

参照架构方案 06 组织仓库：`packages/client/ui-renderer-vue` 与 `packages/client/ui-slots` 承担 Vue Adapter，`packages/vue-ui/` 按领域分组承载唯一正式 Vue UI（`primitives`、`theme`、`layout`、`chat/*`、`workspace/*`、`settings/*`、`plugins/*`），非 UI 官方包保持原路径以支持上游同步。包名继续沿用 `@deepseek-ai/dsh-*` 公开接口，避免引入全仓 import 差异；`.tsx` 内使用 Vue render function，不代表 React。

## 唯一权威状态源

Session、Workspace、连接、流和持久化仍由官方数据对象与 Host 服务拥有。Vue 只订阅不可变快照。布局、选择、草稿等 UI 状态使用官方声明式 Store；组件私有状态使用 Vue ref/computed。不得用 Pinia 重建业务 Session 状态，不得手工建立第二条 RPC 或订阅路径。

## Slot / Factory / 订阅

保留 `single`、`list`、`keyed`、`chain`、`hoc` 及 `root`、`session-maybe`、`session` 语义。父组件通过 children 声明和授权子 Slot。注册必须返回随 Cordis fiber 销毁的 disposer。

Factory 的定义、每个渲染位置的实例、scope 及 Store 身份分开管理。Vue Adapter 负责注册变更通知、标准席位、错误隔离和卸载，业务组件只接收派生 props，不持有 ctx。

Vue selector 返回只读 ShallowRef；这属于必须显式登记的类型适配，不能将改变签名的文件标成官方原样同步。订阅需要覆盖首次读取与订阅之间的更新、相等切片、source 切换、异常与 scope 释放。

## 插件边界

保留 Cordis、模块表和 Host 插件生命周期，不承诺 React UI 插件二进制兼容。React 专用插件必须移植为 Vue 后启用；不能为了某个旧插件重新引入 React Runtime、React Bridge 或旧 EAP shim。

`backend/`、`py-backend/` 和 `dsh-personal/` 均不得成为新 frontend 的运行或构建依赖。官方 Node Host 位于 frontend 的官方包结构中，它不是已废弃的 EAP 后端。
