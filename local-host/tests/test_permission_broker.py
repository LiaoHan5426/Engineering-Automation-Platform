"""Unit tests for Local Host Permission Broker (Stage 3)."""
from __future__ import annotations

from pathlib import Path
import sys
import tempfile
import unittest

LOCAL_HOST_ROOT = Path(__file__).resolve().parents[1]
if str(LOCAL_HOST_ROOT) not in sys.path:
    sys.path.insert(0, str(LOCAL_HOST_ROOT))

from permission_broker import PermissionBroker


class TestPermissionBroker(unittest.TestCase):
    def test_authorizes_inside_root_and_blocks_traversal(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "workspace"
            root.mkdir()
            inside = root / "src" / "main.ts"
            inside.parent.mkdir()
            inside.write_text("export {}\n", encoding="utf-8")

            broker = PermissionBroker(allowed_roots=[root], granted_tier="workspace_write")
            self.assertEqual(broker.authorize_path(inside, "read_only"), inside.resolve())
            self.assertEqual(broker.authorize_path(inside, "workspace_write"), inside.resolve())

            with self.assertRaises(PermissionError):
                broker.authorize_path(inside, "shell_execution")

            with self.assertRaises(PermissionError):
                broker.authorize_path(root / ".." / "outside.txt", "read_only")

    def test_revocation_rejects_immediately(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            broker = PermissionBroker(allowed_roots=[root], granted_tier="full_device_access")
            broker.revoke()
            with self.assertRaises(PermissionError):
                broker.authorize_path(root / "file.txt", "read_only")


if __name__ == "__main__":
    unittest.main()
