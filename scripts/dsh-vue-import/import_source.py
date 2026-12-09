#!/usr/bin/env python3
"""Vendor pinned official Git source, with a bounded, audited Vue overlay.

No network, dependency installation, code generation, or existing-target mutation.
Official bytes come from Git objects (not checkout EOL conversion). Reference
bytes come only from selected tracked worktree paths, so local Vue edits count.
"""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys

PIN = 'ca33fd6843b205e279c7ccb6cb73a472c78f5760'
MANIFEST = 'source-ownership.json'
FORBIDDEN = {'.git', 'node_modules', 'lib', 'dist', 'build', 'coverage', '__pycache__', '.venv', '.cache'}
BUILD_FILES = {
    'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'vite.config.ts',
    'tsconfig.base.json', 'tsconfig.base.client.json', 'tsconfig.client.json',
    'tsconfig.host.json', 'tsconfig.node.base.json', 'tsconfig.json',
    'vitest.config.ts', 'vitest.shared.ts', 'vitest.web.config.ts',
    'vitest.e2e.config.ts', 'vitest.expected.config.ts', 'vitest.snapshot.config.ts',
    'vitest.web-stress.config.ts', 'vitest.web.perf.config.ts',
    'packages/client/pack.client.ts', 'packages/pack.worker.ts',
    'scripts/build.ts', 'scripts/compile-referenced-projects.ts',
    'scripts/client-build-environment.ts', 'scripts/browser-bundled-externals.ts',
    'scripts/dev-web.ts', 'scripts/generate-typert.ts', 'scripts/pack-config.ts',
    'scripts/test-dom-environment.ts', 'scripts/source-parse-uses.ts',
    'scripts/web-product-bundle-isolation.ts', 'scripts/verify-host-runtime-exports.ts',
}
BROWSER_PACKAGES = {
    'packages/experimental/' + name for name in (
        'client-ui-action-cards', 'client-ui-claude-code-mods', 'client-ui-cot-translation',
        'client-ui-creation-recommendations', 'client-ui-forge', 'client-ui-plugin-recommendations',
        'client-ui-stats', 'client-ui-voice-input', 'cua', 'deepseek-chat-import',
        'inspector', 'liveshare', 'session-inspector', 'timeline', 'webworker-runtime')
} | {'packages/extensions/ui-cordis', 'packages/extensions/cordis-client-runner',
     'packages/session/message-quotes', 'packages/session-query/session-log-export'}
EXCEPTIONS = {

    'packages/client/store/src/contract.ts': ('vue-contract', 'Vue readonly ShallowRef selector declarations; store implementation remains official.'),
    'packages/api/session-controller/src/client/sessions/projection-store.ts': ('vue-contract', 'Reviewed UseProjection Ref/ShallowRef selector type signatures; projection state machine unchanged.'),
    'packages/api/remote-access/src/client/mount.ts': ('vue-contract', 'Reviewed useRemoteAccess readonly Ref/ShallowRef client standard-props augmentation.'),
    'packages/typert/generator/src/tsdown-plugin.ts': ('build-adapter', 'Reviewed Vite+ pack plugin type adapter, not host behavior.'),
    'packages/util/time/src/rrule.ts': ('build-adapter', 'Reviewed CommonJS/default versus browser ESM namespace interop for rrule.'),
}


def git(root, *args, data=None):
    return subprocess.run(['git', '-C', str(root), *args], input=data, check=True,
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE).stdout


def inventory(root):
    """Resolve nested reference roots using parent Git index prefix, not globbing."""
    top = Path(git(root, 'rev-parse', '--show-toplevel').decode().strip()).resolve()
    prefix = root.relative_to(top).as_posix()
    prefix = '' if prefix == '.' else prefix + '/'
    raw = git(top, 'ls-files', '--stage', '-z', '--', prefix or '.')
    result = {}
    for record in raw.split(b'\0'):
        if not record:
            continue
        meta, name = record.split(b'\t', 1)
        mode, oid, stage = meta.decode().split()
        name = name.decode('utf-8')
        if prefix and not name.startswith(prefix):
            continue
        name = name[len(prefix):]
        if stage != '0':
            raise ValueError('Unmerged index: ' + name)
        result[name] = (mode, oid)
    return top, prefix, result


def excluded(path):
    parts = PurePosixPath(path).parts
    if not parts or path.startswith('/') or '\\' in path or ':' in path or '..' in parts:
        return 'unsafe-path'
    if any(p in FORBIDDEN or p == '.env' or p.startswith('.env.') for p in parts):
        return 'secrets-or-generated-output'
    if parts[0] in {'docs', 'website', '.agents', '.claude', '.github', '.gitlab'}:
        return 'old-documentation-or-repository-automation'
    if '/'.join(parts[:3]) in {'packages/client/ui-settings-plugins', 'packages/client/ui-settings-plugin-inventory'}:
        return 'reference-only-feature-not-in-official-product-composition'
    if path == MANIFEST:
        return 'replaced-by-current-import-audit'
    if path.endswith(('.md', '.yaml', '.yml')) and (
        len(parts) == 1 and path not in {'pnpm-workspace.yaml', 'pnpm-lock.yaml'}
    ):
        return 'old-root-documentation-or-automation'
    return None


def selector(path):
    if excluded(path):
        return None
    if path in EXCEPTIONS:
        return EXCEPTIONS[path]
    parts = path.split('/')
    if path in BUILD_FILES or (parts[0] in {'packages', 'apps', 'vendor', 'native'} and (
        parts[-1] in {'package.json', 'vite.config.ts'} or re.fullmatch(r'tsconfig(?:\.[\w-]+)?\.json', parts[-1])
    )):
        return 'build-config', 'Vue/Vite+ workspace dependency, compiler, pack, or test configuration; package identity retained.'
    if path.startswith('apps/web/') or path.startswith('apps/desktop/src/client/') or path.startswith('apps/desktop/tests/'):
        return 'vue-browser', 'Web browser entry, assets and browser acceptance tests migrated to Vue.'
    if path.startswith('packages/client/ui-') or path.startswith('packages/client/web/'):
        if '/src/' in path and '/src/client/' not in path:
            # Browser libraries expose components directly from src; plugin host
            # entries and the dockkit pure operation engine are not presentation.
            browser_library = any(path.startswith('packages/client/' + package + '/src/')
                                  for package in ('ui-primitives', 'ui-attachment', 'ui-dockkit', 'ui-slots', 'web'))
            if '/src/engine/' in path or (path.endswith('/src/index.ts') and '/ui-attachment/' in path):
                return None
            if not browser_library and not path.endswith(('/src/css-modules.d.ts', '/src/types.ts')):
                return None
        return 'vue-browser', 'Client UI package presentation, Vue component contracts, assets and browser tests.'
    if path.startswith('packages/test-support/client-runtime/'):
        return 'vue-test-harness', 'Reviewed Vue browser test harness; not the production host runtime.'
    owner = '/'.join(parts[:3])
    if (owner in BROWSER_PACKAGES or path.startswith('packages/client/') or path.startswith('packages/api/')) and (
        '/src/client/' in path or (('/tests/' in path) and '.client.' in parts[-1])
    ):
        return 'vue-browser', 'Browser-only client face or client test; no sibling host/runtime src is selected.'
    return None


def retired_browser(path, reference_paths, content=b''):
    """Only a migrated browser surface owns absence; keep unrelated upstream tests."""
    rule = selector(path)
    react_test = ('/tests/' in path and '.client.' in PurePosixPath(path).name
                  and re.search(rb'''(?:from\s*|import\s*)['"](?:react(?:-dom)?(?:/[^'"]*)?|@testing-library/react)['"]''', content))
    return (path not in reference_paths and rule is not None and rule[0] == 'vue-browser'
            and ('/src/' in path or bool(react_test)))


def merge_root_metadata(official_bytes, reference_bytes):
    official, reference = json.loads(official_bytes), json.loads(reference_bytes)
    restored = []
    for section in ('dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'):
        for name, version in official.get(section, {}).items():
            if isinstance(version, str) and version.startswith('workspace:') and name not in reference.get(section, {}):
                reference.setdefault(section, {})[name] = version
                restored.append(section + ':' + name)
    if not restored:
        return reference_bytes, None
    return ((json.dumps(reference, ensure_ascii=False, indent=2) + '\n').encode('utf-8'),
            'Preserve official workspace dependency closure while adopting reviewed Vue/Vite+ metadata; restored '
            + ', '.join(sorted(restored)) + '.')


def sha(data):
    return hashlib.sha256(data).hexdigest() if data is not None else None


def blobs(root, entries):
    """Read only selected safe official Git blobs, in bounded batches."""
    names = sorted(entries)
    for start in range(0, len(names), 128):
        batch = names[start:start + 128]
        raw = git(root, 'cat-file', '--batch', data=''.join(entries[p][1] + '\n' for p in batch).encode())
        cursor = 0
        for path in batch:
            end = raw.index(b'\n', cursor)
            oid, kind, size = raw[cursor:end].split()
            if kind != b'blob':
                raise ValueError('Not a regular Git blob: ' + path)
            size = int(size)
            cursor = end + 1
            yield path, raw[cursor:cursor + size]
            cursor += size + 1


def import_source(official, reference, destination, expected_sha=PIN):
    official, reference, destination = (p.resolve() for p in (official, reference, destination))
    if not re.fullmatch('[0-9a-f]{40}', expected_sha):
        raise ValueError('Expected SHA must be a full lowercase Git object ID')
    if any(destination == p or p in destination.parents or destination in p.parents for p in (official, reference)):
        raise ValueError('Destination must not overlap either source')
    if destination.exists() and (not destination.is_dir() or any(destination.iterdir())):
        raise ValueError('Destination must be empty')
    top, prefix, oi = inventory(official)
    if prefix:
        raise ValueError('Official must be its checkout root')
    head = git(top, 'rev-parse', 'HEAD').decode().strip()
    if head != expected_sha:
        raise ValueError('Official SHA mismatch: ' + head)
    if git(top, 'status', '--porcelain', '--untracked-files=no').strip():
        raise ValueError('Official checkout must be clean')
    rtop, rprefix, ri = inventory(reference)
    selected = {p: selector(p) for p in sorted(ri) if selector(p)}
    skipped = {p: excluded(p) or ('unsupported-git-symlink' if meta[0] == '120000' else None)
               for p, meta in oi.items()}
    safe = {p: meta for p, meta in oi.items() if not skipped[p]}
    # Validate all readable paths before creating the destination. Never follow a source symlink.
    for source, entries in ((official, safe), (reference, {p: ri[p] for p in selected})):
        for path, (mode, _) in entries.items():
            if mode not in {'100644', '100755'}:
                raise ValueError('Unsupported source mode: ' + path)
            target = source / path
            if any(parent.is_symlink() for parent in (target, *target.parents)):
                raise ValueError('Symlink source rejected: ' + path)
            if not target.is_file():
                raise ValueError('Tracked source missing: ' + path)
    payload = dict(blobs(top, safe))
    originals = {p: sha(data) for p, data in payload.items()}
    records = {p: {'path': p, 'strategy': 'official', 'reason': 'Pinned official Git blob, unchanged.',
                   'official_sha256': sha(data), 'reference_sha256': None, 'output_sha256': sha(data)}
               for p, data in payload.items()}
    for path, (strategy, reason) in selected.items():
        data = (reference / path).read_bytes()
        if path.endswith('/package.json') or path == 'package.json':
            name = json.loads(data)['name']
            if path in payload and name != json.loads(payload[path])['name']:
                raise ValueError('Package rename rejected: ' + path)
        reference_hash = sha(data)
        if path == 'package.json' and path in payload:
            data, merge_reason = merge_root_metadata(payload[path], data)
            if merge_reason:
                strategy, reason = 'build-metadata-merge', merge_reason
        if path in payload and data == payload[path]:
            continue
        payload[path] = data
        records[path] = {'path': path, 'strategy': strategy, 'reason': reason,
                         'official_sha256': originals.get(path), 'reference_sha256': reference_hash, 'output_sha256': sha(data)}
    for path in sorted(list(payload)):
        if retired_browser(path, ri, payload[path]):
            del payload[path]
            records[path] = {'path': path, 'strategy': 'vue-browser-remove',
                             'reason': 'Retired migrated browser-owned source/client test absent from tracked Vue reference; host/runtime paths are not removal-owned.',
                             'official_sha256': originals.get(path), 'reference_sha256': None, 'output_sha256': None}
    # Remove the obsolete pack entrance only where its explicit replacement exists.
    for path in sorted(list(payload)):
        replacement = ('packages/client/pack.client.ts' if path == 'packages/client/tsdown.client.ts'
                       else path[:-len('tsdown.config.ts')] + 'vite.config.ts' if path.endswith('tsdown.config.ts') else None)
        if replacement and replacement in selected and replacement in payload:
            del payload[path]
            records[path] = {'path': path, 'strategy': 'build-remove', 'reason': 'Replaced by reviewed Vite+ entrance ' + replacement,
                             'official_sha256': originals.get(path), 'reference_sha256': None, 'output_sha256': None}
    manifest = {'schema_version': 1, 'official': {'commit': head},
                'reference': {'commit': git(rtop, 'rev-parse', 'HEAD').decode().strip(), 'prefix': rprefix,
                              'content_source': 'selected tracked worktree files; SHA256 is authoritative'},
                'files': [records[p] for p in sorted(records)],
                'excluded_official': [{'path': p, 'reason': skipped[p]} for p in sorted(oi) if skipped[p]],
                'unselected_reference_count': len(ri) - len(selected)}
    destination.mkdir(parents=True, exist_ok=True)
    for path in sorted(payload):
        target = destination / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(payload[path])
        if safe.get(path, ri.get(path, ('100644', '')))[0] == '100755':
            target.chmod(0o755)
    (destination / MANIFEST).write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    # Read back the exact output, checking every ownership entry including removals.
    for entry in manifest['files']:
        target = destination / entry['path']
        actual = sha(target.read_bytes()) if target.is_file() else None
        if actual != entry['output_sha256']:
            raise ValueError('Output verification failed: ' + entry['path'])
    return {'files': len(payload), 'strategies': dict(sorted(Counter(e['strategy'] for e in manifest['files']).items()))}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--official', required=True, type=Path)
    parser.add_argument('--reference', required=True, type=Path)
    parser.add_argument('--destination', required=True, type=Path)
    parser.add_argument('--expected-sha', default=PIN)
    args = parser.parse_args()
    try:
        result = import_source(args.official, args.reference, args.destination, args.expected_sha)
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        print('Import refused: ' + str(error), file=sys.stderr)
        return 1
    print(json.dumps(result, sort_keys=True))
    return 0


if __name__ == '__main__':
    sys.exit(main())
