# DSH Vue & EAP 架构文档索引

本仓库按《DSH-Vue-架构与持续升级方案》与《EAP 目标架构》演进。产品代码保留在 `frontend/`；只有一套正式 Vue Custom UI，不维护 React Reference Edition 或 React Bridge。

## 单一事实源（Single Source of Truth）分工

| 文档 | 权威范围（负责什么） |
| --- | --- |
| [架构与模块归属](architecture.md) | DSH-Vue 内核边界、四层覆盖规范、唯一生产路径、Slot/Factory 语义及外层门户隔离边界 |
| [自有工具前端门户与动态模块基座方案](frontend-portal-mpa.md) | L1/L2 自有工具门户专项设计（`portals/` MF Host 基座、`modules/` 可热插拔业务模块、DSH/外部应用 `iframe`、`@eap/vite-config` / `@eap/app-bridge` / `@eap/access`、阶段实施与 PoC） |
| [目标系统架构设计](target-architecture.md) | EAP 全系统 L1–L8 分层架构、能力归属、控制面网关（`/api/eap`）、引擎监管、Provider Seam、原型交接编排、Local Host 与决策锁 |
| [开发与运行](development.md) | 日常开发命令、`vp` CLI 约束、`DSH_HOME` 隔离与验证层次 |
| [上游持续同步](upstream.md) | `deepseek-harness` 固定 SHA 同步流程与分类审查台账 |
| [验收与当前状态](acceptance.md) | 已实测通过/失败/未验证的构建、单测与真实 Host E2E 记录 |

原 EAP 文档已废弃，不再作为开发依据。`dsh-personal/` 是只读历史 Vue 迁移参考，不是产品运行依赖。Java backend 和 Python py-backend 已从 main 工作区移除，原目录及本地数据保存在仓库外备份。
