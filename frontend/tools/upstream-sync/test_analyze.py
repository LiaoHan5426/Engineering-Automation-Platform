"""Behavior tests for the read-only upstream change classifier."""
import importlib.util
from pathlib import Path
import unittest

MODULE = Path(__file__).with_name('analyze.py')
spec = importlib.util.spec_from_file_location('dsh_upstream_analyze', MODULE)
analyze = importlib.util.module_from_spec(spec)
if MODULE.exists():
    spec.loader.exec_module(analyze)


class AnalyzeTests(unittest.TestCase):
    def test_exact_contract_exceptions_override_official_package_policy(self):
        self.assertEqual(analyze.strategy('packages/client/store/src/index.ts'), 'passthrough')
        self.assertEqual(analyze.strategy('packages/client/store/src/contract.ts'), 'contract')

    def test_ui_and_runtime_faces_are_not_conflated(self):
        self.assertEqual(analyze.strategy('packages/experimental/timeline/src/client/Timeline.tsx'), 'behavior-only')
        self.assertEqual(analyze.strategy('packages/experimental/timeline/src/index.ts'), 'passthrough')
        self.assertEqual(analyze.strategy('packages/client/ui-chat/src/client/index.ts'), 'behavior-only')
        self.assertEqual(analyze.strategy('packages/client/ui-renderer/src/client/vue/slots.ts'), 'contract')

    def test_upstream_paths_map_to_local_vue_ui_layout(self):
        self.assertEqual(
            analyze.local_path('packages/client/ui-chat/src/client/index.ts'),
            'packages/vue-ui/chat/ui-chat/src/client/index.ts',
        )
        self.assertEqual(
            analyze.local_path('packages/client/ui-renderer/src/client/vue/slots.ts'),
            'packages/client/ui-renderer-vue/src/client/vue/slots.ts',
        )
        self.assertEqual(
            analyze.local_path('packages/client/store/src/index.ts'),
            'packages/client/store/src/index.ts',
        )
        self.assertEqual(
            analyze.local_path('packages/client/ui-slots/src/index.ts'),
            'packages/client/ui-slots/src/index.ts',
        )

    def test_nul_diff_preserves_whitespace_and_deletions(self):
        self.assertEqual(analyze.parse_changes(b'M\0packages/core/a b.ts\0D\0apps/web/old.tsx\0'),
                         [('M', 'packages/core/a b.ts'), ('D', 'apps/web/old.tsx')])
        with self.assertRaises(ValueError):
            analyze.parse_changes(b'M\0missing-final-nul')

    def test_bad_sha_is_rejected_before_any_git_lookup(self):
        for value in ['main', 'ca33fd6', 'A' * 40, 'a' * 39 + ' ', '--help']:
            with self.assertRaises(ValueError):
                analyze.validate_sha(value)
        self.assertEqual(analyze.validate_sha('a' * 40), 'a' * 40)


if __name__ == '__main__':
    unittest.main()
