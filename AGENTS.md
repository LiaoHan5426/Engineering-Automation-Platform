# Agent guidance — DSH Vue

先读 [架构](docs/architecture.md)、[开发入口](docs/development.md)与[验收状态](docs/acceptance.md)。当前方案替代旧 EAP 架构；Java backend 与 Python py-backend 不适用，不为新前端扩展旧服务。

## 范围与唯一生产路径

- 产品工程位于 `frontend/`：官方 DSH Runtime / 数据层 → Vue Adapter → 唯一 Vue Custom UI。
- `dsh-personal/` 只作历史迁移参考，不修改，也不成为构建或运行依赖。允许选择性移植经过核对的 Vue UI / Adapter，逐文件登记来源；禁止整仓替换成 Personal 定制。
- 保留 Vite+ CLI；安装、开发、构建和测试通过 `vp` 执行。Web 由官方 DSH Host 注入启动清单，不能拿裸 Vite 页面代替产品。
- 不维护 React Reference Edition、React Bridge 或旧 EAP shim。React UI 插件必须先移植，不能以兼容为由恢复双运行时。
- frontend 验收通过后才能移除 backend / py-backend；删除前保留未提交工作和本地数据，不擅自清库。

## 模块归属

- 官方 Core、Cordis、Host、RPC、Store 引擎尽量原样。以 `frontend/upstream-lock.json` 和 `migration-manifest.json` 为来源依据；越界修改必须有具体消费者、理由和测试。
- 订阅、Slot / Factory 类型与生命周期差异只放 Vue Adapter。保留所有 Slot kind、scope、授权、优先级、动态卸载及错误隔离语义。
- Vue UI 通过派生 props、官方 Store 与服务交互；不要重建 Session、Workspace 或 RPC 的第二状态源。
- 初版保留官方 CSS Modules、token、locale 和主要交互；后续直接演进正式 Vue 源码，不持续生成第二套 UI。
- 上游同步按[固定 SHA、分类审查与变更台账](docs/upstream.md)执行。网络 Git 命令使用 `git -c http.proxy=http://127.0.0.1:10809 ...`，不更改全局代理。

## 工作与验证

- 先 `git status`，读定义和消费者后再改；保留本地改动，不擅自提交、推送、合并或改写历史。
- 一个用户目标对应一个连贯验收出口；不为仪式拆碎，也不拿局部构建冒充产品完成。
- 新行为先写失败测试，再实现并复验。保留授权、审批、取消、重连、去重、恢复、草稿保护和订阅销毁断言，不削弱测试换绿灯。
- 类型、契约、Replay、真实 Host E2E、视觉与升级实验分别记录。历史 Personal 测试不计为本轮通过。
- 不读取、打印或提交凭据；源码和文档 UTF-8 无 BOM。报告明确 passed / failed / skipped / unverified。
