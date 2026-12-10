# Stage 1.5 Architecture Decision Record (ADR)

Based on Stage 1A static audits (`stage-1a-sdk-coverage.md`, `stage-1a-frontend-closure.json`, `stage-1a-capability-bypass.md`, `stage-1a-seam-graph.md`) and Stage 1B PoC verification (`apps/web/vite.config.ts` + `scripts/dev-web.ts` + `packages/sdk/server` vs `packages/host/webserver`).

## ADR-1: Local Host Form (LK-23 / LK-24) -> Full Local Host

- **Evidence**: `stage-1a-capability-bypass.md` identified **101** non-local-provider backend/engine packages in `frontend/packages/` that directly call `node:fs`, `node:child_process`, `node:os`, `node-pty`, `process.cwd()`, or `process.env`.
- **Decision**: Adopt **Full Local Host** for Device Local execution — the user's machine runs a local DSH runtime instance managed by `local-host/`, communicating with the Control Plane (`backend/py/eap-server`) over an authenticated WSS Device Channel, while LLM credentials and enterprise policies remain centralized on the Control Plane.
- **Unlocks**: Closes LK-23 and satisfies LK-24.

## ADR-2: Control Plane Language (LK-3 / § 8.4) -> Python 3.11+ (FastAPI + Pydantic)

- **Evidence**: Official `deepseek-harness-sdk` and `deepseek-harness-runtime-bin` wheel are Python-first (`frontend/python/sdk` & `sdk-runtime`). Knowledge base, rules, experts, and AI ecosystem tooling integrate natively in Python.
- **Decision**: Standardize `backend/py/eap-server` on **Python 3.11+ (FastAPI + Pydantic v2)**. All product business APIs and events are defined language-agnostically in `backend/contracts/` (OpenAPI + JSON Schema), preserving replaceability.

## ADR-3: Dual Channel Strategy & Runtime Ownership (LK-2 / LK-22)

- **Evidence**:
  - `stage-1a-sdk-coverage.md` shows `packages/api/*` (9 packages) exposes `/api/remote.mux`, `terminal-controller` PTY WS, `workspace-files`, and `__DSH_BOOT__` injection, which are **not** present in `deepseek-harness-sdk`.
  - `packages/sdk/server` and `packages/host/webserver` each instantiate their own process-local Cordis `Context` (`new Context()`). They cannot share in-memory Cordis fibers, approval state, or session write locks across OS processes.
- **Decision**:
  1. **Channel A (Default Baseline)**: Control Plane `gateway` reverse-proxies HTTP (`/api`, `/plugins`, `/__dsh_dev_index__`, `/open-in-app`) and WebSocket (`/api/remote.mux`) to the managed `dsh web` Host process (`engine_host`).
  2. **Channel B (Headless SDK Executor)**: `engine_host` drives `dsh --profile sdk` via stdio JSON-RPC only for headless/scheduled/background turns in an isolated `DSH_HOME` or non-overlapping `sessionId` namespace.
- **Unlocks**: Locks LK-2 as Channel A default; resolves LK-22.

## ADR-4: Dev Experience (LK-21)

- **Evidence**: `frontend/apps/web/vite.config.ts` (`dshDevHostBridge` + `DSH_WEB_DEV_HOST`) and `frontend/scripts/dev-web.ts` already implement Vite HMR spliced with Host-injected `__DSH_BOOT__` and `/api` + `/plugins` proxy.
- **Decision**: Retain `vp -C frontend run dev:web` as the unified single-command dev entrypoint, and avoid requiring full product builds for Vue UI edits.

## ADR-5: Frontend Entry Convergence (§ 8.4)

- **Decision**: Keep `apps/web` as the primary workbench entry; implement `prototype` and `console` as modular views/packages (`frontend/packages/prototype`, etc.) or dedicated routes first, splitting into separate `apps/*` only if independent deployment/auth boundaries are required.
