"""Engine Supervisor: lifecycle state machine, DSH_HOME isolation, and session routing."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Protocol

from .contracts_gen import EngineState, EngineStatus


class SessionRouteStore(Protocol):
    def get(self, session_id: str) -> str | None: ...
    def set(self, session_id: str, engine_id: str) -> None: ...
    def delete(self, session_id: str) -> None: ...
    def count_for_engine(self, engine_id: str) -> int: ...


class InMemoryRouteStore:
    def __init__(self) -> None:
        self._routes: dict[str, str] = {}

    def get(self, session_id: str) -> str | None:
        return self._routes.get(session_id)

    def set(self, session_id: str, engine_id: str) -> None:
        self._routes[session_id] = engine_id

    def delete(self, session_id: str) -> None:
        self._routes.pop(session_id, None)

    def count_for_engine(self, engine_id: str) -> int:
        return sum(1 for eid in self._routes.values() if eid == engine_id)


ALLOWED_TRANSITIONS: dict[EngineState, set[EngineState]] = {
    EngineState.STOPPED: {EngineState.STARTING},
    EngineState.STARTING: {EngineState.READY, EngineState.START_FAILED},
    EngineState.START_FAILED: {EngineState.STARTING, EngineState.STOPPED},
    EngineState.READY: {EngineState.BUSY, EngineState.DRAINING, EngineState.CRASHED},
    EngineState.BUSY: {EngineState.READY, EngineState.DRAINING, EngineState.CRASHED},
    EngineState.DRAINING: {EngineState.STOPPED, EngineState.CRASHED},
    EngineState.CRASHED: {EngineState.RECOVERING, EngineState.STOPPED},
    EngineState.RECOVERING: {EngineState.READY, EngineState.STOPPED},
}


@dataclass
class ManagedEngine:
    engine_id: str
    dsh_home: str
    channel: str  # "channel_a_web_host" | "channel_b_sdk_stdio"
    state: EngineState = EngineState.STOPPED
    pid: int | None = None
    origin_url: str | None = None
    audit_log: list[str] = field(default_factory=list)


class EngineSupervisor:
    """Manages DSH engine instances with explicit DSH_HOME and session routing."""

    def __init__(self, route_store: SessionRouteStore | None = None) -> None:
        self._engines: dict[str, ManagedEngine] = {}
        self._routes: SessionRouteStore = route_store or InMemoryRouteStore()

    def register_engine(
        self,
        engine_id: str,
        dsh_home: str,
        channel: str = "channel_a_web_host",
        origin_url: str | None = None,
    ) -> ManagedEngine:
        if not dsh_home or not dsh_home.strip():
            raise ValueError("DSH_HOME must be a non-empty explicit path (never fallback to ~/.dsh)")
        if channel not in ("channel_a_web_host", "channel_b_sdk_stdio"):
            raise ValueError(f"Unsupported engine channel: {channel}")
        engine = ManagedEngine(
            engine_id=engine_id,
            dsh_home=dsh_home.strip(),
            channel=channel,
            origin_url=origin_url,
        )
        engine.audit_log.append(f"registered:{channel}")
        self._engines[engine_id] = engine
        return engine

    def transition(self, engine_id: str, target: EngineState, pid: int | None = None) -> ManagedEngine:
        engine = self._engines.get(engine_id)
        if engine is None:
            raise KeyError(f"Unknown engine: {engine_id}")
        allowed = ALLOWED_TRANSITIONS.get(engine.state, set())
        if target not in allowed:
            raise ValueError(f"Invalid engine transition {engine.state.value} -> {target.value}")
        prev = engine.state
        engine.state = target
        if pid is not None:
            engine.pid = pid
        if target == EngineState.STOPPED:
            engine.pid = None
        engine.audit_log.append(f"{prev.value}->{target.value}")
        return engine

    def bind_session(self, session_id: str, engine_id: str) -> None:
        engine = self._engines.get(engine_id)
        if engine is None:
            raise KeyError(f"Unknown engine: {engine_id}")
        if engine.state not in (EngineState.READY, EngineState.BUSY):
            raise ValueError(f"Engine {engine_id} is {engine.state.value}, cannot accept session {session_id}")
        self._routes.set(session_id, engine_id)

    def resolve_session_engine(self, session_id: str) -> ManagedEngine | None:
        engine_id = self._routes.get(session_id)
        if engine_id is None:
            return None
        return self._engines.get(engine_id)

    def list_status(self) -> list[EngineStatus]:
        return [
            EngineStatus(
                engineId=e.engine_id,
                state=e.state,
                dshHome=e.dsh_home,
                channel=e.channel,
                pid=e.pid,
                activeSessions=self._routes.count_for_engine(e.engine_id),
            )
            for e in self._engines.values()
        ]

    def get_channel_a_origin(self) -> str | None:
        for engine in self._engines.values():
            if engine.channel == "channel_a_web_host" and engine.origin_url and engine.state in (
                EngineState.READY,
                EngineState.BUSY,
            ):
                return engine.origin_url
        return None
