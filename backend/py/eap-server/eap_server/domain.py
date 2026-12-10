"""Class D Authoritative Domain Services: Workspaces, Devices, Handoff, and Event Log."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any
import uuid

from .contracts_gen import (
    DevicePermissionTier,
    EventCategory,
    EventEnvelope,
    ExecutionEnvironment,
    HandoffRecord,
    HandoffState,
    WorkspaceBinding,
)


@dataclass
class DeviceRecord:
    device_id: str
    tenant_id: str
    tier: DevicePermissionTier
    revoked: bool = False
    allowed_roots: list[str] = field(default_factory=list)


class DomainStore:
    """In-memory authoritative store for Control Plane Class D state (Stage 2)."""

    def __init__(self) -> None:
        self.workspaces: dict[str, WorkspaceBinding] = {}
        self.devices: dict[str, DeviceRecord] = {}
        self.handoffs: dict[str, HandoffRecord] = {}
        self._handoff_by_idempotency: dict[str, str] = {}
        self.events: list[EventEnvelope] = []
        self._seen_event_ids: set[str] = set()
        self._next_seq = 1

    # --- Workspaces & Devices ---
    def register_device(
        self,
        device_id: str,
        tenant_id: str,
        tier: DevicePermissionTier = DevicePermissionTier.READ_ONLY,
        allowed_roots: list[str] | None = None,
    ) -> DeviceRecord:
        rec = DeviceRecord(
            device_id=device_id,
            tenant_id=tenant_id,
            tier=tier,
            revoked=False,
            allowed_roots=list(allowed_roots or []),
        )
        self.devices[device_id] = rec
        return rec

    def revoke_device(self, device_id: str) -> None:
        dev = self.devices.get(device_id)
        if dev is None:
            raise KeyError(f"Unknown device: {device_id}")
        dev.revoked = True

    def bind_workspace(self, binding: WorkspaceBinding) -> WorkspaceBinding:
        if binding.environment == ExecutionEnvironment.DEVICE_LOCAL:
            if not binding.deviceId:
                raise ValueError("device_local workspace requires deviceId")
            dev = self.devices.get(binding.deviceId)
            if dev is None or dev.revoked:
                raise PermissionError(f"Device {binding.deviceId} is unregistered or revoked")
            if dev.tenant_id != binding.tenantId:
                raise PermissionError("Cross-tenant device binding rejected")
        self.workspaces[binding.workspaceId] = binding
        return binding

    # --- Handoff State Machine ---
    def start_handoff(self, workspace_id: str, artifact: dict[str, Any], idempotency_key: str) -> HandoffRecord:
        existing_id = self._handoff_by_idempotency.get(idempotency_key)
        if existing_id is not None:
            return self.handoffs[existing_id]
        if workspace_id not in self.workspaces:
            raise KeyError(f"Unknown workspace: {workspace_id}")
        handoff_id = f"ho-{uuid.uuid4().hex[:12]}"
        rec = HandoffRecord(
            handoffId=handoff_id,
            revision=1,
            state=HandoffState.DRAFT,
            workspaceId=workspace_id,
            sessionId=None,
            idempotencyKey=idempotency_key,
            artifact=dict(artifact),
        )
        self.handoffs[handoff_id] = rec
        self._handoff_by_idempotency[idempotency_key] = handoff_id
        return rec

    def commit_handoff(self, handoff_id: str, session_id: str | None = None) -> HandoffRecord:
        rec = self.handoffs.get(handoff_id)
        if rec is None:
            raise KeyError(f"Unknown handoff: {handoff_id}")
        if rec.state in (HandoffState.FROZEN, HandoffState.DISPATCH_PENDING, HandoffState.SESSION_CREATED):
            # Idempotent commit
            return rec
        if rec.state not in (HandoffState.DRAFT, HandoffState.REFINING, HandoffState.APPROVED):
            raise ValueError(f"Cannot commit handoff from state {rec.state.value}")
        updated = rec.model_copy(
            update={
                "state": HandoffState.SESSION_CREATED if session_id else HandoffState.FROZEN,
                "sessionId": session_id or rec.sessionId,
            }
        )
        self.handoffs[handoff_id] = updated
        return updated

    # --- Event Log with Idempotent Append & Sequence Resume ---
    def append_event(
        self,
        event_id: str,
        category: EventCategory,
        session_id: str,
        payload: dict[str, Any],
    ) -> EventEnvelope:
        if event_id in self._seen_event_ids:
            for ev in self.events:
                if ev.eventId == event_id:
                    return ev
        env = EventEnvelope(
            eventId=event_id,
            sequence=self._next_seq,
            category=category,
            sessionId=session_id,
            payload=dict(payload),
        )
        self._next_seq += 1
        self._seen_event_ids.add(event_id)
        self.events.append(env)
        return env

    def events_since(self, since_sequence: int = 0, session_id: str | None = None) -> list[EventEnvelope]:
        return [
            ev
            for ev in self.events
            if ev.sequence > since_sequence and (session_id is None or ev.sessionId == session_id)
        ]
