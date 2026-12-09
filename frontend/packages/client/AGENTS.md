# Client guidance — DSH Vue

本目录遵循 `../../AGENTS.md` 的模块归属和根仓库 `docs/architecture.md`。这是唯一正式 Vue 客户端，不再适用旧 React/tsdown 指南。

## 数据与渲染

- Connection / Store / Session / RPC 继续使用官方数据对象。Store 的实现不持有 Vue，框架适配只改变 selector 类型与订阅绑定。
- `ui-renderer` 拥有 Vue 挂载、Slot / Factory 渲染、标准席位、错误边界与销毁。业务组件不能持有 ctx 或重建订阅。
- selector 在 Vue setup 内创建并返回只读 Ref；渲染读取 `.value`。不能机械模拟 React 重复执行函数与 Hook 调用顺序。
- 注册必须随 Cordis fiber 释放；父 entries 的 children 既声明也授权 Slot。保留 single/list/keyed/chain/hoc 与全部 scope 语义。
- Store 通过注册声明共享，读 useStore、写 actions；Factory 的每个渲染位置拥有独立 occurrence 身份。
- 业务状态不复制到 Pinia；组件私有状态使用 ref/computed，跨入口的 UI 状态使用官方声明式 Store。

## 组件与包

- `ui-primitives` 负责共享控件；特性插件之间不得值导入组件，组合通过 Slot / Factory，服务通过 Cordis 注入。
- 组件只接收派生 props、JSON 兼容值和回调。公用 VNode 内容通过 Slot，不引入 ReactNode 或 React Bridge。
- 优先保留官方 CSS Modules、语义 token 和 typed locale。`.tsx` 中可以是 Vue render function，不能按后缀判断框架。
- 组件身份和 key 表示实际实体，不为消除警告随意分配。草稿、焦点和会话切换必须有回归覆盖。
- 新插件同时登记包 manifest、客户端编译引用和真实 Host profile 组成；空页面成功不证明插件进入生产加载链。
- 包的公开 exports 保持最小；测试通过相对路径访问内部实现，不为测试扩大公共 API。

## 构建与验收

- 保留 Vite+；包构建配置是 `vite.config.ts` 的 pack 字段，客户端共享 preset 是 `pack.client.ts`。
- 浏览器通过共享模块表获得唯一 Vue 身份，动态插件按官方 manifest 及 closure loader 加载。
- 测试留在包根 tests；定向 `vp test run --config vitest.config.ts <路径>`。真实 Host 浏览器测试使用 `vitest.web.config.ts`，录制 fixture 不等于真实模型验收。
- Slot / Factory / scope / Store / 生命周期改动必须覆盖动态注册卸载、stale authorization、订阅释放和错误隔离；不得降低断言换绿灯。
- 初版对比固定官方视觉与交互；后续对比本产品基准，持续跟随运行时与协议，不重新引入 Reference Edition。
- 上游原样文件、Vue 适配和本地验收修复分别记录在 source-ownership / reviewed-adaptations；变更后执行兼容性指纹检查。
