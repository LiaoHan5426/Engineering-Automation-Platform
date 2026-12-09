"""Regression checks for the imported-source fingerprint gate."""
import importlib.util
import hashlib
import json
import os
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('source_gate', Path(__file__).with_name('verify.py'))
assert spec is not None and spec.loader is not None and spec.origin is not None
gate = importlib.util.module_from_spec(spec)
if Path(spec.origin).exists():
    spec.loader.exec_module(gate)


class SourceGateTests(unittest.TestCase):
    def test_changed_file_requires_an_exact_reviewed_fingerprint(self):
        with tempfile.TemporaryDirectory(dir=os.environ.get('TMPDIR')) as directory:
            root = Path(directory)
            (root / 'source.ts').write_bytes(b'changed')
            baseline = {'files': [{'path': 'source.ts', 'output_sha256': hashlib.sha256(b'official').hexdigest()}]}
            (root / 'source-ownership.json').write_text(json.dumps(baseline))
            (root / 'reviewed-adaptations.json').write_text(json.dumps({'files': []}))
            with self.assertRaises(ValueError):
                gate.verify(root)
            review = {'files': [{'path': 'source.ts', 'output_sha256': hashlib.sha256(b'changed').hexdigest(), 'reason': 'Reviewed Vue adapter'}]}
            (root / 'reviewed-adaptations.json').write_text(json.dumps(review))
            self.assertEqual(gate.verify(root), 1)

    def test_retired_file_cannot_reappear(self):
        with tempfile.TemporaryDirectory(dir=os.environ.get('TMPDIR')) as directory:
            root = Path(directory)
            (root / 'source-ownership.json').write_text(json.dumps({'files': [{'path': 'react.ts', 'output_sha256': None}]}))
            (root / 'reviewed-adaptations.json').write_text(json.dumps({'files': []}))
            self.assertEqual(gate.verify(root), 1)
            (root / 'react.ts').write_bytes(b'restored bridge')
            with self.assertRaises(ValueError):
                gate.verify(root)


if __name__ == '__main__':
    unittest.main()
