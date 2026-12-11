/* AUTO-GENERATED from backend/contracts/schema/control-plane.schema.json. Do not edit by hand. */

export type EngineState =
  | "STOPPED"
  | "STARTING"
  | "READY"
  | "BUSY"
  | "DRAINING"
  | "START_FAILED"
  | "CRASHED"
  | "RECOVERING";
export type ExecutionEnvironment = "server_local" | "device_local" | "ssh_remote" | "sandbox";
export type HandoffState =
  | "DRAFT"
  | "REFINING"
  | "APPROVED"
  | "FROZEN"
  | "DISPATCH_PENDING"
  | "SESSION_CREATED"
  | "IMPLEMENTING"
  | "VERIFYING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED"
  | "RETRY_PENDING";
export type DevicePermissionTier =
  | "read_only"
  | "workspace_write"
  | "restricted_tools"
  | "shell_execution"
  | "full_device_access";
export type CancelKind =
  | "request_cancel"
  | "turn_cancel"
  | "tool_cancel"
  | "process_kill"
  | "stream_unsubscribe";
export type EventCategory =
  | "session_persisted"
  | "token_delta"
  | "approval"
  | "terminal_output"
  | "file_watch";

export interface RpcRequest {
  readonly requestId: string;
  readonly method: string;
  readonly params?: Record<string, unknown> | null;
  readonly deadline?: number | null;
  readonly idempotencyKey?: string | null;
}

export interface RpcCancelRequest {
  readonly requestId: string;
  readonly kind: CancelKind;
  readonly reason?: string | null;
}

export interface RpcError {
  readonly code: string;
  readonly message: string;
  readonly details?: Record<string, unknown> | null;
}

export interface EngineStatus {
  readonly engineId: string;
  readonly state: EngineState;
  readonly dshHome: string;
  readonly channel: string;
  readonly pid?: number | null;
  readonly activeSessions: number;
}

export interface WorkspaceBinding {
  readonly workspaceId: string;
  readonly tenantId: string;
  readonly environment: ExecutionEnvironment;
  readonly deviceId?: string | null;
  readonly rootPath: string;
}

export interface HandoffRecord {
  readonly handoffId: string;
  readonly revision: number;
  readonly state: HandoffState;
  readonly workspaceId: string;
  readonly sessionId?: string | null;
  readonly idempotencyKey: string;
  readonly artifact: Record<string, unknown>;
}

export interface EventEnvelope {
  readonly eventId: string;
  readonly sequence: number;
  readonly category: EventCategory;
  readonly sessionId: string;
  readonly payload: Record<string, unknown>;
}

export type RpcResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: RpcError };
