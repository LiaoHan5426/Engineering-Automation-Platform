# DSH Vue

本仓库按《DSH-Vue-架构与持续升级方案》重构。产品代码保留在 `frontend/`；只有一套正式 Vue Custom UI，不维护 React Reference Edition 或 React Bridge。

- [架构与模块归属](architecture.md)
- [开发与运行](development.md)
- [上游持续同步](upstream.md)
- [验收与当前状态](acceptance.md)
- [自有工具前端门户方案（MPA 门户 + 业务域 iframe）](frontend-portal-mpa.md)

原 EAP 文档已废弃，不再作为开发依据。`dsh-personal/` 是只读历史 Vue 迁移参考，不是产品运行依赖。Java backend 和 Python py-backend 已从 main 工作区移除，原目录及本地数据保存在仓库外备份。
