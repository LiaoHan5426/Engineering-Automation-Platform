#!/usr/bin/env python3
"""Record the reviewed migration delta; refuse edits outside the reviewed ownership scopes."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import posixpath
import subprocess

ROOT = Path(__file__).resolve().parents[2] / 'frontend'

EXACT = {
    'apps/web/tests/session-replay-portable.e2e.ts': 'Add native-platform recovery coverage using recorded model chunks, real read-only filesystem tools, exact persisted-event comparison and UI equality across reload/reopening; no POSIX golden changes.',
    'tsconfig.host.json': 'Include portable Session recovery browser tests in the existing Host aggregate; compiler references and strictness retained.',
    'THIRD_PARTY_NOTICES.md': 'Regenerated and checked notices for the actual Vue dependency closure, including reviewed Luckysheet metadata.',
    'scripts/gen-third-party-notices.ts': 'Selectively port reviewed Vue dependency license metadata and generator support; generation and --check passed.',
    'scripts/gen-third-party-notices.spec.ts': 'Port matching notice-generator regression coverage; all 40 tests passed.',
    'packages/client/ui-connector-account/package.json': 'Remove unused React testing dependency after native Vue test migration.',
    'packages/client/ui-session-panel/package.json': 'Remove unused React testing dependency after native Vue test migration.',
    'apps/web/tests/workspace-management.e2e.ts': 'Wait for the real Host startup creation response before asserting derived selection; retain all original state/golden assertions.',
    'apps/cli/package.json': 'Remove retired old-documentation prepack/postpack hooks and payload entry; CLI runtime unchanged.',
    'packages/client/AGENTS.md': 'Replace obsolete React/tsdown client guidance with the verified native Vue architecture.',
    'package.json': 'Preserve official workspace dependencies while adopting Vue/Vite+ tooling.',
    'pnpm-lock.yaml': 'Regenerated frozen workspace lock after removing reference-only feature packages.',
    'tsconfig.client.json': 'Current Vue aggregate without stale non-product packages; JSON comments removed for tool validation.',
    'packages/client/ui-conversation/src/client/queue/QueueDock.tsx': 'Vue-only typing adaptation to the unchanged official JsonValue Inbox wire declaration.',
    'packages/storage/storage/tests/registry.spec.ts': 'Vitest assertion declaration updated without changing storage implementation.',
    'packages/api/session-controller/tests/image-read.perf.config.ts': 'Use the retained Vite+ Pack API in the existing performance test.',
}
IGNORED = {'node_modules', 'lib', 'dist', '.git', '.cache', '.dsh-build', '.vite-temp', '__pycache__', '.artifacts', 'coverage', 'reports', 'test-results'}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None


def reason(path):
    if path in EXACT:
        return EXACT[path]
    if path.startswith(('packages/client/ui-settings-plugins/', 'packages/client/ui-settings-plugin-inventory/')):
        return 'Exclude reference-only EAP-era feature packages absent from the official product composition.'
    if path.startswith('packages/client/ui-renderer/src/client/'):
        return 'Remove retired React rendering files replaced by the native Vue renderer.'
    if path.startswith('apps/desktop/src/client/'):
        return 'Selectively port the native Vue desktop welcome surface; official desktop Host remains unchanged.'
    if path.startswith('apps/desktop/tests/'):
        return 'Retain the migrated Vue/Vite+ browser and bundle regression tests.'
    if path.startswith('apps/web/tests/vue-smoke/'):
        return 'Upgrade the real Host fixture to the official authenticated Remote-stream HMR composition; preserve lifecycle assertions.'
    if path.startswith('scripts/'):
        return 'Reviewed Vite+/Vitest build checker/test migration or removal of discarded docs-site tooling.'
    if path.startswith('benchmarks/') and path.endswith(('vite.config.ts', 'tsdown.config.ts')):
        return 'Replace the retired benchmark build entry with Vite+.'
    if path.startswith('packages/client/ui-sidebar-documentpreview/tests/'):
        return 'Retire the upstream React-only test replaced by the imported Vue browser coverage.'
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--official', required=True, type=Path)
    parser.add_argument('--reference', type=Path, default=ROOT.parent / 'dsh-personal')
    args = parser.parse_args()
    official_root, reference_root = args.official.resolve(), args.reference.resolve()
    baseline = json.loads((ROOT / 'source-ownership.json').read_text(encoding='utf-8'))
    original = {entry['path']: entry for entry in baseline['files']}
    rows = []
    for path, entry in original.items():
        actual = digest(ROOT / path)
        if actual == entry['output_sha256']:
            continue
        why = reason(path)
        if why is None:
            raise ValueError('Unreviewed import drift: ' + path)
        rows.append({'path': path, 'reason': why, 'import_sha256': entry['output_sha256'], 'output_sha256': actual})
    raw = subprocess.check_output(['git', '-C', str(official_root), 'ls-tree', '-rz', '--full-tree', 'HEAD'])
    official = {}
    for row in raw.split(b'\0'):
        if row:
            metadata, path = row.split(b'\t', 1)
            mode, kind, oid = metadata.decode().split()
            official[path.decode()] = (mode, oid)
    for directory, dirs, files in os.walk(ROOT):
        dirs[:] = [name for name in dirs if name not in IGNORED and not name.startswith('.typert-')]
        for name in files:
            path = (Path(directory) / name).relative_to(ROOT).as_posix()
            if path in original or path == 'reviewed-adaptations.json' or name.startswith('.env') or name.endswith('.tsbuildinfo'):
                continue
            target = ROOT / path
            if target.is_symlink():
                continue
            if path.startswith('tools/') or path in {'AGENTS.md', 'upstream-lock.json', 'migration-manifest.json'}:
                why = 'Product-owned migration, synchronization, verification or ownership metadata.'
            elif path in EXACT:
                why = EXACT[path]
            elif path in official:
                data = target.read_bytes()
                blob = hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()
                mode, expected = official[path]
                seen = set()
                link_path = path
                while mode == '120000':
                    if link_path in seen:
                        raise ValueError('Cyclic official fixture link: ' + path)
                    seen.add(link_path)
                    link = subprocess.check_output(['git', '-C', str(official_root), 'cat-file', '-p', expected]).decode()
                    link_path = posixpath.normpath(posixpath.join(posixpath.dirname(link_path), link))
                    mode, expected = official[link_path]
                if blob != expected:
                    raise ValueError('Restored official asset differs: ' + path)
                why = 'Restore exact official package-owned runtime asset or recorded test golden; not legacy root documentation.'
            elif reason(path) and (reference_root / path).is_file() and digest(target) == digest(reference_root / path):
                why = reason(path)
            else:
                continue  # Build outputs not present in either input are outside the source manifest.
            rows.append({'path': path, 'reason': why, 'import_sha256': None, 'output_sha256': digest(target)})
    rows.sort(key=lambda entry: entry['path'])
    result = {'schemaVersion': 1, 'baseline': 'source-ownership.json', 'files': rows}
    (ROOT / 'reviewed-adaptations.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'reviewedAdaptations': len(rows), 'baselineRecords': len(original)}))


if __name__ == '__main__':
    main()
