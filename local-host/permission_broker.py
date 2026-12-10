"""Local Host Permission Broker: directory authorization, traversal/symlink guard, tier & revocation checks."""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

TIER_ORDER = {
    "read_only": 1,
    "workspace_write": 2,
    "restricted_tools": 3,
    "shell_execution": 4,
    "full_device_access": 5,
}


@dataclass
class PermissionBroker:
    allowed_roots: list[Path]
    granted_tier: str = "read_only"
    revoked: bool = False
    audit_log: list[str] = field(default_factory=list)

    def __post_init__(self) -> None:
        self.allowed_roots = [Path(r).resolve() for r in self.allowed_roots]
        if self.granted_tier not in TIER_ORDER:
            raise ValueError(f"Unknown permission tier: {self.granted_tier}")

    def revoke(self) -> None:
        self.revoked = True
        self.audit_log.append("revoked")

    def authorize_path(self, target: str | Path, required_tier: str = "read_only") -> Path:
        if self.revoked:
            self.audit_log.append(f"denied:revoked:{target}")
            raise PermissionError("Local Host access has been revoked")
        if required_tier not in TIER_ORDER:
            raise ValueError(f"Unknown required tier: {required_tier}")
        if TIER_ORDER[self.granted_tier] < TIER_ORDER[required_tier]:
            self.audit_log.append(f"denied:tier:{required_tier}:{target}")
            raise PermissionError(
                f"Operation requires tier {required_tier}, but granted tier is {self.granted_tier}"
            )
        resolved = Path(target).resolve()
        for root in self.allowed_roots:
            try:
                resolved.relative_to(root)
                self.audit_log.append(f"allowed:{required_tier}:{resolved}")
                return resolved
            except ValueError:
                continue
        self.audit_log.append(f"denied:outside_root:{resolved}")
        raise PermissionError(f"Path {resolved} is outside authorized workspace roots")
