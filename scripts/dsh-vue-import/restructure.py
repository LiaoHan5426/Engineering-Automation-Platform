"""Deterministic physical Vue package relocation; semantic edits are emitted as V4A patches."""
import difflib
import os
import posixpath
from pathlib import Path
import re

CHAT = {'ui-chat', 'ui-conversation', 'ui-message-feedback', 'ui-reference', 'ui-trajectory', 'ui-session', 'ui-session-panel', 'ui-session-status', 'ui-attachment'}
WORKSPACE = {'ui-workspace', 'ui-sidebar', 'ui-sidebar-right', 'ui-sidebar-browser', 'ui-sidebar-files', 'ui-sidebar-documentpreview', 'ui-sidebar-terminal', 'ui-file-actions', 'ui-file-drag', 'ui-open-in-app', 'ui-directory-picker-browse', 'ui-directory-picker-native', 'ui-dockkit'}
IGNORED = {'node_modules', 'lib', 'dist', '.git', '.cache', '__pycache__', '.dsh-build', '.artifacts', '.vite-temp', 'coverage'}


def package_destination(name):
    if not name.startswith('ui-') or name == 'ui-slots':
        return None
    if name == 'ui-renderer':
        return 'packages/client/ui-renderer-vue'
    if name in {'ui-primitives', 'ui-theme', 'ui-layout'}:
        return 'packages/vue-ui/' + name[3:]
    group = 'settings' if name.startswith('ui-settings') else 'chat' if name in CHAT else 'workspace' if name in WORKSPACE else 'plugins'
    return 'packages/vue-ui/' + group + '/' + name


def relocated(path, mapping):
    for source in sorted(mapping, key=len, reverse=True):
        if path == source or path.startswith(source + '/'):
            return mapping[source] + path[len(source):]
    return path


def rewrite(path, text, mapping):
    """Rebase relative path literals and root-qualified paths, preserving npm identities."""
    new_path = relocated(path, mapping)
    old_parent, new_parent = posixpath.dirname(path), posixpath.dirname(new_path)
    def relative(match):
        quote, value = match.group(1), match.group(2)
        if not value.startswith(('./', '../')) or '\\' in value:
            return match.group(0)
        target = posixpath.normpath(posixpath.join(old_parent, value))
        new_target = relocated(target, mapping)
        rebased = posixpath.relpath(new_target, new_parent or '.')
        if not rebased.startswith('.'):
            rebased = './' + rebased
        # Root-qualified globs and package references retain their explicit ./ spelling.
        if new_path == path and new_target == target:
            return match.group(0)
        return quote + rebased + quote
    text = re.sub(r"(['\"`])(\.{1,2}/[^'\"`\r\n]+)\1", relative, text)
    # Rebase embedded root paths (CLI strings, URL inputs, tests and public package metadata).
    for source in sorted(mapping, key=len, reverse=True):
        text = re.sub(re.escape(source) + r"(?=/|['\"`\s]|$)", mapping[source], text)
    # Domain packages add one directory level. Keep existing depth and add only the Vue UI depth.
    text = text.replace('packages/*/*/', 'packages/{*/*,vue-ui/*/*}/')
    return text


def discover(root):
    mapping = {}
    for directory in (root / 'packages/client').iterdir():
        destination = package_destination(directory.name)
        if destination and (directory / 'package.json').is_file():
            mapping[directory.relative_to(root).as_posix()] = destination
    return mapping


def source_files(root):
    for directory, dirs, files in os.walk(root):
        dirs[:] = [name for name in dirs if name not in IGNORED and not name.startswith(('.typert-', '.generated-'))]
        for name in files:
            path = Path(directory) / name
            if name.startswith('.env') or path.is_symlink():
                continue
            if path.suffix in {'.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.yaml', '.yml', '.html', '.vue'}:
                if name in {'pnpm-lock.yaml', 'source-ownership.json', 'reviewed-adaptations.json', 'historical-delta.json', 'migration-manifest.json', 'upstream-lock.json'} or name.endswith('.tsbuildinfo'):
                    continue
                if path.relative_to(root).parts[0] == 'snapshots':
                    continue
                yield path


def changes(root, mapping):
    for source in source_files(root):
        path = source.relative_to(root).as_posix()
        old = source.read_text(encoding='utf-8')
        new = rewrite(path, old, mapping)
        if source.name.startswith('tsconfig') and new != old:
            new = re.sub(r'^\s*//[^\n]*\n', '', new, flags=re.M)
        if new != old:
            yield path, relocated(path, mapping), old, new


def patch_for(root, rows, moved=False):
    parts = ['*** Begin Patch\n']
    for old_path, new_path, old, new in rows:
        parts += ['*** Update File: ' + str(root / (new_path if moved else old_path)) + '\n']
        for line in list(difflib.unified_diff(old.splitlines(), new.splitlines(), n=3))[2:]:
            parts.append(('@@' if line.startswith('@@') else line) + '\n')
    return ''.join(parts) + '*** End Patch\n'
