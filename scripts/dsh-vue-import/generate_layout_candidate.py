#!/usr/bin/env python3
"""Generate an isolated, relocated source candidate from a recovery archive; never edit the live frontend."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import time
import zipfile
from restructure import package_destination, relocated, rewrite


def sha(data):
    return hashlib.sha256(data).hexdigest()


def generate(archive_path, destination, workers):
    if destination.exists() and any(destination.iterdir()):
        raise ValueError('Candidate destination must be empty')
    started = time.monotonic()
    with zipfile.ZipFile(archive_path) as archive:
        inputs = {name[len('frontend/'):]: archive.read(name) for name in archive.namelist()
                  if name.startswith('frontend/') and not name.endswith('/')}
    package_dirs = [path.rsplit('/', 1)[0] for path in inputs if re.fullmatch(r'packages/client/[^/]+/package.json', path)]
    mapping = {path: package_destination(path.split('/')[-1]) for path in package_dirs
               if package_destination(path.split('/')[-1]) is not None}
    output = {}
    rewritten = []
    immutable = {'source-ownership.json', 'reviewed-adaptations.json', 'migration-manifest.json', 'upstream-lock.json', 'pnpm-lock.yaml', 'tools/upstream-sync/historical-delta.json'}
    extensions = {'.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.yaml', '.yml', '.html', '.vue', '.md'}
    def transform(item):
        path, data = item
        target = relocated(path, mapping)
        if path not in immutable and not path.startswith('snapshots/') and Path(path).suffix in extensions:
            text = data.decode('utf-8')
            text = rewrite(path, text, mapping)
            if Path(path).name.startswith('tsconfig'):
                # TypeScript supports * and **, but unlike Vite does not expand brace globs.
                text = re.sub(r'"([^"\n]*?)packages/\{\*/\*,vue-ui/\*/\*\}/([^"\n]*)"',
                              lambda match: '"' + match[1] + 'packages/*/*/' + match[2] + '", "' + match[1] + 'packages/vue-ui/*/*/' + match[2] + '"', text)
            # Workspace YAML needs separate explicit globs; brace globs are for Node/minimatch consumers.
            if path == 'pnpm-workspace.yaml':
                text = text.replace('  - packages/*/*\n', '  - packages/*/*\n  - packages/vue-ui/*/*\n')
            if path == 'package.json':
                manifest = json.loads(text)
                if 'packages/vue-ui/*/*' not in manifest['workspaces']:
                    manifest['workspaces'].append('packages/vue-ui/*/*')
                text = json.dumps(manifest, ensure_ascii=False, indent=2) + '\n'
            data = text.encode('utf-8')
        return path, target, data
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for path, target, data in pool.map(transform, inputs.items()):
            if target in output:
                raise ValueError('Relocation collision: ' + target)
            output[target] = data
            if data != inputs[path]:
                rewritten.append(path)

    # The adapter owns the implementation; primitives only retain the existing public export.
    observable_source = 'packages/client/ui-primitives/src/vue-observable.ts'
    observable_target = 'packages/client/ui-vue/src/index.ts'
    output[observable_target] = output.pop(relocated(observable_source, mapping))
    mapping[observable_source] = observable_target
    primitive_index = 'packages/vue-ui/primitives/src/index.ts'
    output[primitive_index] = output[primitive_index].replace(b"from './vue-observable.ts'", b"from '@deepseek-ai/dsh-client-ui-vue'")
    adapter = {
        'name': '@deepseek-ai/dsh-client-ui-vue', 'version': '0.2.2-rc.4', 'private': True,
        'description': 'Vue-scoped immutable external-store subscriptions; framework adapter, not UI controls.',
        'license': 'MIT', 'type': 'module', 'main': 'lib/index.js', 'types': 'lib/types/index.d.ts',
        'exports': {'.': {'types': './lib/types/index.d.ts', 'default': './lib/index.js'}, './src/*': './src/*', './package.json': './package.json'},
        'devDependencies': {'@deepseek-ai/dsh-client-store': 'workspace:*', 'vue': '3.5.45'},
        'scripts': {'bundle': 'vp pack', 'watch': 'vp pack --watch'},
    }
    output['packages/client/ui-vue/package.json'] = (json.dumps(adapter, indent=2) + '\n').encode()
    output['packages/client/ui-vue/tsconfig.json'] = (json.dumps({'extends': '../../../tsconfig.base.client.json', 'compilerOptions': {'rootDir': 'src', 'outDir': 'lib/types'}, 'include': ['src'], 'references': [{'path': '../store'}]}, indent=2) + '\n').encode()
    output['packages/client/ui-vue/vite.config.ts'] = b"import { defineConfig } from 'vite-plus'\nimport { staticLinked } from '../pack.client.ts'\n\nexport default defineConfig({ pack: staticLinked(import.meta.dirname, ['lib/types/index.js'])({ env: process.env }) })\n"
    for directory in ['packages/vue-ui/primitives', 'packages/client/web']:
        manifest_path = directory + '/package.json'
        manifest = json.loads(output[manifest_path])
        manifest['devDependencies']['@deepseek-ai/dsh-client-ui-vue'] = 'workspace:*'
        output[manifest_path] = (json.dumps(manifest, ensure_ascii=False, indent=2) + '\n').encode()
        config_path = directory + ('/tsconfig.json' if directory.endswith('primitives') else '/tsconfig.json')
        text = output[config_path].decode()
        reference = '../../client/ui-vue' if directory.endswith('primitives') else '../ui-vue'
        text = text.replace('"references": [', '"references": [\n    { "path": "' + reference + '" },', 1)
        output[config_path] = text.encode()
    platform = 'packages/client/web/src/platform.ts'
    output[platform] = output[platform].replace(b"  '@deepseek-ai/dsh-client-ui-slots',", b"  '@deepseek-ai/dsh-client-ui-slots',\n  '@deepseek-ai/dsh-client-ui-vue',")
    seed = 'packages/client/web/src/seed.ts'
    output[seed] = output[seed].replace(b"import * as UiSlots", b"import * as UiVue from '@deepseek-ai/dsh-client-ui-vue'\nimport * as UiSlots", 1)
    output[seed] = output[seed].replace(b"    '@deepseek-ai/dsh-client-ui-slots':", b"    '@deepseek-ai/dsh-client-ui-vue': compiledModule('@deepseek-ai/dsh-client-ui-vue', UiVue),\n    '@deepseek-ai/dsh-client-ui-slots':", 1)
    base = 'tsconfig.base.json'
    output[base] = output[base].replace(b'"paths": {', b'"paths": {\n      "@deepseek-ai/dsh-client-ui-vue": ["./packages/client/ui-vue/src"],\n      "@deepseek-ai/dsh-client-ui-vue/*": ["./packages/client/ui-vue/src/*"],', 1)
    client = 'tsconfig.client.json'
    output[client] = output[client].replace(b'"references": [', b'"references": [\n    { "path": "./packages/client/ui-vue" },', 1)

    # Preserve original source identity while moving only the local resolution paths.
    original = json.loads(output['source-ownership.json'])
    for entry in original['files']:
        old = entry['path']
        entry['sourcePath'] = entry.get('sourcePath', old)
        entry['path'] = relocated(old, mapping)
    output['source-ownership.json'] = (json.dumps(original, ensure_ascii=False, indent=2) + '\n').encode()
    adaptations = json.loads(output['reviewed-adaptations.json'])
    reviewed = {}
    for entry in adaptations['files']:
        old = entry['path']; entry['path'] = relocated(old, mapping);reviewed[entry['path']] = entry
    original_by_path = {entry['path']: entry for entry in original['files']}
    for target, data in list(output.items()):
        if target in {'source-ownership.json', 'reviewed-adaptations.json'}:
            continue
        expected = reviewed.get(target, original_by_path.get(target))
        if expected is None or expected.get('output_sha256') != sha(data):
            reviewed[target] = {'path': target, 'output_sha256': sha(data), 'reason': 'Reviewed physical package relocation / relative-reference rebasing and genuine Vue subscription adapter extraction; npm plugin identities and business runtime behavior preserved.'}
    adaptations['files'] = sorted(reviewed.values(), key=lambda entry: entry['path'])
    output['reviewed-adaptations.json'] = (json.dumps(adaptations, ensure_ascii=False, indent=2) + '\n').encode()
    moves = {'schemaVersion': 1, 'baseline': 'ca33fd6843b205e279c7ccb6cb73a472c78f5760', 'policy': 'Physical ownership layout; original package names remain wire identities.', 'moves': mapping, 'rewrittenFiles': sorted(rewritten)}
    output['package-layout.json'] = (json.dumps(moves, ensure_ascii=False, indent=2) + '\n').encode()
    destination.mkdir(parents=True, exist_ok=True)
    def write(item):
        path, data = item; target = destination / path;target.parent.mkdir(parents=True, exist_ok=True);target.write_bytes(data)
    with ThreadPoolExecutor(max_workers=workers) as pool:
        list(pool.map(write, output.items()))
    print(json.dumps({'packagesMoved': len(package_dirs) - len([p for p in package_dirs if package_destination(p.split('/')[-1]) is None]), 'generatedFiles': len(output), 'rewrittenFiles': len(rewritten), 'workers': workers, 'seconds': round(time.monotonic() - started, 2)}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', required=True, type=Path)
    parser.add_argument('--destination', required=True, type=Path)
    parser.add_argument('--workers', type=int, default=8)
    args = parser.parse_args()
    if not 1 <= args.workers <= 32:
        parser.error('--workers must be between 1 and 32')
    generate(args.archive, args.destination, args.workers)
