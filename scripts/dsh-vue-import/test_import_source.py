"""Run with: python -m unittest discover -s scripts/dsh-vue-import -v."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).with_name('import_source.py')


def git(root, *args):
    return subprocess.check_output(['git', '-C', str(root), *args], stderr=subprocess.STDOUT).decode().strip()


class ImportTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(dir=os.environ.get('TMPDIR'))
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.official = self.root / 'official'
        self.parent = self.root / 'parent'
        self.reference = self.parent / 'reference'
        self.dest = self.root / 'dest'
        for repo in (self.official, self.parent):
            repo.mkdir()
            git(repo, 'init', '-q')
            git(repo, 'config', 'user.email', 'test@example.invalid')
            git(repo, 'config', 'user.name', 'Import Test')
            git(repo, 'config', 'core.autocrlf', 'false')
        files = {
            'package.json': '{"name":"@deepseek-ai/dsh-root"}',
            'LICENSE': 'MIT',
            'README.md': 'old root docs',
            'packages/core/agent/src/types.ts': 'official runtime\n',
            'packages/client/store/src/index.ts': 'immutable store\n',
            'packages/client/store/src/contract.ts': 'official selectors\n',
            'packages/client/ui-chat/src/client/index.ts': 'React UI\n',
            'packages/client/ui-chat/package.json': '{"name":"@deepseek-ai/dsh-client-ui-chat"}',
        }
        for base in (self.official, self.reference):
            for path, content in files.items():
                self.put(base, path, content)
        self.put(self.reference, 'packages/core/agent/src/types.ts', 'DO NOT IMPORT')
        self.put(self.reference, 'packages/client/ui-chat/src/client/index.ts', 'Vue UI\n')
        self.put(self.reference, 'packages/client/store/src/contract.ts', 'Vue selectors\n')
        self.put(self.reference, 'packages/client/ui-chat/.env', 'SECRET')
        self.put(self.reference, 'packages/client/ui-chat/node_modules/private.js', 'SECRET')
        self.put(self.reference, 'packages/client/ui-chat/lib/generated.js', 'GENERATED')
        for repo in (self.official, self.parent):
            git(repo, 'add', '.')
            git(repo, 'commit', '-qm', 'fixture')
        self.sha = git(self.official, 'rev-parse', 'HEAD')

    def put(self, base, path, content):
        target = base / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content.encode('utf-8'))

    def run_import(self):
        return subprocess.run([sys.executable, str(SCRIPT), '--official', str(self.official),
                               '--reference', str(self.reference), '--destination', str(self.dest),
                               '--expected-sha', self.sha], capture_output=True, text=True)

    def test_import_audits_selective_overlay_and_preserves_runtime(self):
        result = self.run_import()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.dest / 'packages/core/agent/src/types.ts').read_bytes(), b'official runtime\n')
        self.assertEqual((self.dest / 'packages/client/ui-chat/src/client/index.ts').read_bytes(), b'Vue UI\n')
        manifest = json.loads((self.dest / 'source-ownership.json').read_text())
        entries = {entry['path']: entry for entry in manifest['files']}
        ui = entries['packages/client/ui-chat/src/client/index.ts']
        self.assertEqual(ui['reference_sha256'], hashlib.sha256(b'Vue UI\n').hexdigest())
        self.assertEqual(ui['official_sha256'], hashlib.sha256(b'React UI\n').hexdigest())
        self.assertEqual(ui['strategy'], 'vue-browser')
        self.assertTrue(ui['reason'])
        self.assertEqual(entries['packages/client/store/src/contract.ts']['strategy'], 'vue-contract')
        self.assertEqual(entries['packages/client/store/src/index.ts']['strategy'], 'official')
        self.assertEqual(manifest['reference']['prefix'], 'reference/')
        self.assertFalse((self.dest / 'README.md').exists())
        self.assertFalse(any('.env' in p or '/node_modules/' in p or '/lib/' in p for p in entries))
        self.assertEqual(manifest['official']['commit'], self.sha)

    def test_ui_package_host_and_pure_engine_remain_official(self):
        paths = ['packages/client/ui-chat/src/index.ts',
                 'packages/client/ui-dockkit/src/engine/controller.ts']
        for path in paths:
            self.put(self.official, path, 'official host or engine\n')
            self.put(self.reference, path, 'reference unrelated change\n')
        git(self.official, 'add', '.')
        git(self.official, 'commit', '-qm', 'host fixture')
        git(self.parent, 'add', '.')
        git(self.parent, 'commit', '-qm', 'host reference')
        self.sha = git(self.official, 'rev-parse', 'HEAD')
        result = self.run_import()
        self.assertEqual(result.returncode, 0, result.stderr)
        for path in paths:
            self.assertEqual((self.dest / path).read_bytes(), b'official host or engine\n')

    def test_refuses_nonempty_destination_and_wrong_pin(self):
        self.dest.mkdir()
        self.put(self.dest, 'keep.txt', 'user data')
        self.assertNotEqual(self.run_import().returncode, 0)
        self.assertEqual((self.dest / 'keep.txt').read_text(), 'user data')
        (self.dest / 'keep.txt').unlink()
        self.sha = '0' * 40
        self.assertNotEqual(self.run_import().returncode, 0)
        self.assertEqual(list(self.dest.iterdir()), [])

    def test_output_manifest_is_deterministic(self):
        self.assertEqual(self.run_import().returncode, 0)
        original = (self.dest / 'source-ownership.json').read_bytes()
        self.dest = self.root / 'another-empty-destination'
        self.assertEqual(self.run_import().returncode, 0)
        self.assertEqual((self.dest / 'source-ownership.json').read_bytes(), original)

    def test_official_symlink_is_audited_without_dereferencing(self):
        oid = subprocess.check_output(['git', '-C', str(self.official), 'hash-object', '-w', '--stdin'], input=b'../../secret').decode().strip()
        git(self.official, 'update-index', '--add', '--cacheinfo', '120000,' + oid + ',fixture-link')
        git(self.official, 'commit', '-qm', 'symlink fixture')
        # Windows checkouts materialize Git links as ordinary link-text files.
        self.put(self.official, 'fixture-link', '../../secret')
        self.sha = git(self.official, 'rev-parse', 'HEAD')
        result = self.run_import()
        self.assertEqual(result.returncode, 0, result.stderr)
        audit = json.loads((self.dest / 'source-ownership.json').read_text())
        self.assertIn({'path': 'fixture-link', 'reason': 'unsupported-git-symlink'}, audit['excluded_official'])
        self.assertFalse((self.dest / 'fixture-link').exists())

    def test_retired_browser_files_removed_but_runtime_and_host_tests_preserved(self):
        retired = ['packages/client/ui-renderer/src/client/app.tsx',
                   'packages/client/ui-renderer/tests/retired.client.spec.tsx']
        protected = ['packages/core/agent/src/official-only.ts',
                     'packages/client/ui-renderer/src/official-host.ts',
                     'packages/client/ui-renderer/tests/upstream.host.spec.ts',
                     'packages/client/ui-renderer/tests/upstream.client.spec.ts']
        for path in retired + protected:
            self.put(self.official, path, "import React from 'react'\n" if path in retired else 'official only\n')
        git(self.official, 'add', '.')
        git(self.official, 'commit', '-qm', 'retired browser fixtures')
        self.sha = git(self.official, 'rev-parse', 'HEAD')
        result = self.run_import()
        self.assertEqual(result.returncode, 0, result.stderr)
        entries = {e['path']: e for e in json.loads((self.dest / 'source-ownership.json').read_text())['files']}
        for path in retired:
            self.assertFalse((self.dest / path).exists())
            self.assertEqual(entries[path]['strategy'], 'vue-browser-remove')
            self.assertIsNone(entries[path]['output_sha256'])
        for path in protected:
            self.assertEqual((self.dest / path).read_bytes(), b'official only\n')

    def test_root_manifest_merges_official_workspace_dependencies(self):
        self.put(self.official, 'package.json', json.dumps({'name': '@deepseek-ai/dsh-root', 'devDependencies': {
            '@deepseek-ai/dsh-forge-gitlab': 'workspace:*',
            '@deepseek-ai/dsh-tool-session-list': 'workspace:*', 'react': '18'}}))
        self.put(self.reference, 'package.json', json.dumps({'name': '@deepseek-ai/dsh-root', 'devDependencies': {'vue': '3'}}))
        git(self.official, 'add', '.')
        git(self.official, 'commit', '-qm', 'workspace dependencies')
        self.sha = git(self.official, 'rev-parse', 'HEAD')
        result = self.run_import()
        self.assertEqual(result.returncode, 0, result.stderr)
        deps = json.loads((self.dest / 'package.json').read_text())['devDependencies']
        self.assertEqual(deps['@deepseek-ai/dsh-forge-gitlab'], 'workspace:*')
        self.assertEqual(deps['@deepseek-ai/dsh-tool-session-list'], 'workspace:*')
        self.assertNotIn('react', deps)
        entry = next(e for e in json.loads((self.dest / 'source-ownership.json').read_text())['files'] if e['path'] == 'package.json')
        self.assertEqual(entry['strategy'], 'build-metadata-merge')

    def test_runtime_markdown_and_recorded_goldens_are_not_legacy_docs(self):
        paths = ['packages/preset/example/skills/demo/SKILL.md', 'snapshots/web/example/ui.expected.md']
        for path in paths:
            self.put(self.official, path, 'official runtime or test asset\n')
        git(self.official, 'add', '.')
        git(self.official, 'commit', '-qm', 'runtime markdown assets')
        self.sha = git(self.official, 'rev-parse', 'HEAD')
        result = self.run_import()
        self.assertEqual(result.returncode, 0, result.stderr)
        for path in paths:
            self.assertEqual((self.dest / path).read_bytes(), b'official runtime or test asset\n')

    def test_reference_only_feature_is_not_added_to_the_official_product(self):
        path = 'packages/client/ui-settings-plugins/src/client/index.ts'
        self.put(self.reference, path, 'unrelated reference feature\n')
        git(self.parent, 'add', '.')
        git(self.parent, 'commit', '-qm', 'reference-only feature')
        result = self.run_import()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertFalse((self.dest / path).exists())

    def test_package_rename_is_refused_before_writing(self):
        self.put(self.reference, 'packages/client/ui-chat/package.json', '{"name":"renamed"}')
        result = self.run_import()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('Package rename', result.stderr)
        self.assertFalse(self.dest.exists())


if __name__ == '__main__':
    unittest.main()
