"""Tests for tools/change-analyzer/analyze_changes.py."""
import importlib.util
from pathlib import Path
import unittest

MODULE = Path(__file__).with_name("analyze_changes.py")
spec = importlib.util.spec_from_file_location("dsh_change_analyzer", MODULE)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


class ChangeAnalyzerTests(unittest.TestCase):
    def test_groups_packages_and_recommends_gates(self):
        summary = mod.summarize_changes([
            {"status": "M", "path": "packages/client/ui-chat/src/client/Message.tsx"},
            {"status": "M", "path": "packages/client/ui-renderer/src/client/vue/slots.ts"},
            {"status": "A", "path": "packages/core/agent/src/index.ts"},
        ])
        pkgs = {p["package"]: p for p in summary["packages"]}
        self.assertIn("packages/vue-ui/chat/ui-chat", pkgs)
        self.assertIn("packages/client/ui-renderer-vue", pkgs)
        self.assertIn("packages/core/agent", pkgs)
        self.assertEqual(
            summary["recommendedGates"],
            ["contract", "e2e", "replay", "typecheck", "unit", "visual"],
        )


if __name__ == "__main__":
    unittest.main()
