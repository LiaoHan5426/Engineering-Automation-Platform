#!/usr/bin/env python3
"""Verify imported files and explicitly reviewed adaptation hashes, without upstream access."""
import argparse
import hashlib
import json
from pathlib import Path


def verify(root: Path) -> int:
    """Reject changed, missing or resurrected files not covered by the exact reviewed fingerprint."""
    original = json.loads((root / 'source-ownership.json').read_text(encoding='utf-8'))
    reviewed = json.loads((root / 'reviewed-adaptations.json').read_text(encoding='utf-8'))
    entries = {entry['path']: entry for entry in original['files']}
    for entry in reviewed['files']:
        if not entry.get('reason'):
            raise ValueError('Reviewed adaptation needs a reason: ' + entry['path'])
        entries[entry['path']] = entry
    failures = []
    for path, entry in entries.items():
        relative = Path(path)
        if relative.is_absolute() or '..' in relative.parts:
            raise ValueError('Unsafe source path: ' + path)
        target = root / relative
        digest = hashlib.sha256(target.read_bytes()).hexdigest() if target.is_file() else None
        if digest != entry['output_sha256']:
            failures.append(path)
    if failures:
        raise ValueError('Source fingerprints differ: ' + ', '.join(failures))
    return len(entries)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[2])
    args = parser.parse_args()
    print(json.dumps({'verifiedFiles': verify(args.root), 'status': 'passed'}))
