"""AUTO-GENERATED from backend/contracts/schema/control-plane.schema.json. Do not edit by hand."""
from __future__ import annotations

from enum import Enum
from typing import Any, Optional
from pydantic import BaseModel, Field

class EngineState(str, Enum):
    STOPPED = "STOPPED"
    STARTING = "STARTING"
    READY = "READY"
    BUSY = "BUSY"
    DRAINING = "DRAINING"
    START_FAILED = "START_FAILED"
    CRASHED = "CRASHED"
    RECOVERING = "RECOVERING"

class ExecutionEnvironment(str, Enum):
    SERVER_LOCAL = "server_local"
    DEVICE_LOCAL = "device_local"
    SSH_REMOTE = "ssh_remote"
    SANDBOX = "sandbox"

class HandoffState(str, Enum):
    DRAFT = "DRAFT"
    REFINING = "REFINING"
    APPROVED = "APPROVED"
    FROZEN = "FROZEN"
    DISPATCH_PENDING = "DISPATCH_PENDING"
    SESSION_CREATED = "SESSION_CREATED"
    IMPLEMENTING = "IMPLEMENTING"
    VERIFYING = "VERIFYING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"
    RETRY_PENDING = "RETRY_PENDING"

class DevicePermissionTier(str, Enum):
    READ_ONLY = "read_only"
    WORKSPACE_WRITE = "workspace_write"
    RESTRICTED_TOOLS = "restricted_tools"
    SHELL_EXECUTION = "shell_execution"
    FULL_DEVICE_ACCESS = "full_device_access"

class CancelKind(str, Enum):
    REQUEST_CANCEL = "request_cancel"
    TURN_CANCEL = "turn_cancel"
    TOOL_CANCEL = "tool_cancel"
    PROCESS_KILL = "process_kill"
    STREAM_UNSUBSCRIBE = "stream_unsubscribe"

class EventCategory(str, Enum):
    SESSION_PERSISTED = "session_persisted"
    TOKEN_DELTA = "token_delta"
    APPROVAL = "approval"
    TERMINAL_OUTPUT = "terminal_output"
    FILE_WATCH = "file_watch"

class RpcRequest(BaseModel):
    requestId: str
    method: str
    params: Optional[dict[str, Any]] = None
    deadline: Optional[int] = None
    idempotencyKey: Optional[str] = None

class RpcCancelRequest(BaseModel):
    requestId: str
    kind: CancelKind
    reason: Optional[str] = None

class RpcError(BaseModel):
    code: str
    message: str
    details: Optional[dict[str, Any]] = None

class EngineStatus(BaseModel):
    engineId: str
    state: EngineState
    dshHome: str
    channel: str
    pid: Optional[int] = None
    activeSessions: int

class WorkspaceBinding(BaseModel):
    workspaceId: str
    tenantId: str
    environment: ExecutionEnvironment
    deviceId: Optional[str] = None
    rootPath: str

class HandoffRecord(BaseModel):
    handoffId: str
    revision: int
    state: HandoffState
    workspaceId: str
    sessionId: Optional[str] = None
    idempotencyKey: str
    artifact: dict[str, Any]

class EventEnvelope(BaseModel):
    eventId: str
    sequence: int
    category: EventCategory
    sessionId: str
    payload: dict[str, Any]
