"""Tests for physical package relocation and reference rebasing."""
import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location('layout', Path(__file__).with_name('restructure.py'))
assert spec is not None and spec.loader is not None
layout = importlib.util.module_from_spec(spec)
if Path(__file__).with_name('restructure.py').exists():
    spec.loader.exec_module(layout)


class LayoutTests(unittest.TestCase):
    def test_domains_and_adapter_have_distinct_real_homes(self):
        self.assertEqual(layout.package_destination('ui-primitives'), 'packages/vue-ui/primitives')
        self.assertEqual(layout.package_destination('ui-renderer'), 'packages/client/ui-renderer-vue')
        self.assertEqual(layout.package_destination('ui-chat'), 'packages/vue-ui/chat/ui-chat')
        self.assertEqual(layout.package_destination('ui-settings-models'), 'packages/vue-ui/settings/ui-settings-models')
        self.assertEqual(layout.package_destination('ui-workspace'), 'packages/vue-ui/workspace/ui-workspace')
        self.assertEqual(layout.package_destination('ui-plugin-manager'), 'packages/vue-ui/plugins/ui-plugin-manager')
        self.assertIsNone(layout.package_destination('ui-slots'))
        self.assertIsNone(layout.package_destination('store'))

    def test_relative_imports_and_project_references_follow_both_ends(self):
        mapping = {'packages/client/ui-chat': 'packages/vue-ui/chat/ui-chat',
                   'packages/client/ui-primitives': 'packages/vue-ui/primitives'}
        text = "import x from '../ui-primitives/src/index.ts'\n"
        self.assertEqual(layout.rewrite('packages/client/ui-chat/test.ts', text, mapping),
                         "import x from '../../primitives/src/index.ts'\n")
        config = '{"extends":"../../../tsconfig.base.client.json","references":[{"path":"../ui-primitives"}]}'
        changed = layout.rewrite('packages/client/ui-chat/tsconfig.json', config, mapping)
        self.assertIn('"../../../../tsconfig.base.client.json"', changed)
        self.assertIn('"../../primitives"', changed)

    def test_internal_relative_identity_and_package_specifiers_stay_stable(self):
        mapping = {'packages/client/ui-chat': 'packages/vue-ui/chat/ui-chat'}
        text = "import './Message.tsx'\nimport x from '@deepseek-ai/dsh-client-ui-chat'"
        self.assertEqual(layout.rewrite('packages/client/ui-chat/src/index.ts', text, mapping), text)

    def test_root_paths_and_globs_follow_layout(self):
        mapping = {'packages/client/ui-chat': 'packages/vue-ui/chat/ui-chat'}
        self.assertEqual(layout.rewrite('tsconfig.json', '"./packages/client/ui-chat"', mapping),
                         '"./packages/vue-ui/chat/ui-chat"')
        self.assertEqual(layout.rewrite('scripts/check.ts', '"packages/*/*/package.json"', mapping),
                         '"packages/{*/*,vue-ui/*/*}/package.json"')


if __name__ == '__main__':
    unittest.main()
