#!/usr/bin/env python3
"""Classify an exact upstream Git delta; never merge or advance accepted state."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
import subprocess

CONTRACT_FILES = {
    'packages/client/store/src/contract.ts',
    'packages/api/session-controller/src/client/sessions/projection-store.ts',
    'packages/api/remote-access/src/client/mount.ts',
}

UPSTREAM_TO_LOCAL_PACKAGES = {
    'packages/client/ui-renderer': 'packages/client/ui-renderer-vue',
    'packages/client/ui-primitives': 'packages/vue-ui/primitives',
    'packages/client/ui-theme': 'packages/vue-ui/theme',
    'packages/client/ui-layout': 'packages/vue-ui/layout',
    'packages/client/ui-attachment': 'packages/vue-ui/chat/ui-attachment',
    'packages/client/ui-chat': 'packages/vue-ui/chat/ui-chat',
    'packages/client/ui-conversation': 'packages/vue-ui/chat/ui-conversation',
    'packages/client/ui-message-feedback': 'packages/vue-ui/chat/ui-message-feedback',
    'packages/client/ui-reference': 'packages/vue-ui/chat/ui-reference',
    'packages/client/ui-session': 'packages/vue-ui/chat/ui-session',
    'packages/client/ui-session-panel': 'packages/vue-ui/chat/ui-session-panel',
    'packages/client/ui-session-status': 'packages/vue-ui/chat/ui-session-status',
    'packages/client/ui-trajectory': 'packages/vue-ui/chat/ui-trajectory',
    'packages/client/ui-directory-picker-browse': 'packages/vue-ui/workspace/ui-directory-picker-browse',
    'packages/client/ui-directory-picker-native': 'packages/vue-ui/workspace/ui-directory-picker-native',
    'packages/client/ui-dockkit': 'packages/vue-ui/workspace/ui-dockkit',
    'packages/client/ui-file-actions': 'packages/vue-ui/workspace/ui-file-actions',
    'packages/client/ui-file-drag': 'packages/vue-ui/workspace/ui-file-drag',
    'packages/client/ui-open-in-app': 'packages/vue-ui/workspace/ui-open-in-app',
    'packages/client/ui-sidebar': 'packages/vue-ui/workspace/ui-sidebar',
    'packages/client/ui-sidebar-browser': 'packages/vue-ui/workspace/ui-sidebar-browser',
    'packages/client/ui-sidebar-documentpreview': 'packages/vue-ui/workspace/ui-sidebar-documentpreview',
    'packages/client/ui-sidebar-files': 'packages/vue-ui/workspace/ui-sidebar-files',
    'packages/client/ui-sidebar-right': 'packages/vue-ui/workspace/ui-sidebar-right',
    'packages/client/ui-sidebar-terminal': 'packages/vue-ui/workspace/ui-sidebar-terminal',
    'packages/client/ui-workspace': 'packages/vue-ui/workspace/ui-workspace',
    'packages/client/ui-settings': 'packages/vue-ui/settings/ui-settings',
    'packages/client/ui-settings-account': 'packages/vue-ui/settings/ui-settings-account',
    'packages/client/ui-settings-agent-loop': 'packages/vue-ui/settings/ui-settings-agent-loop',
    'packages/client/ui-settings-general': 'packages/vue-ui/settings/ui-settings-general',
    'packages/client/ui-settings-models': 'packages/vue-ui/settings/ui-settings-models',
    'packages/client/ui-settings-session-log': 'packages/vue-ui/settings/ui-settings-session-log',
    'packages/client/ui-settings-shell': 'packages/vue-ui/settings/ui-settings-shell',
    'packages/client/ui-settings-subagent': 'packages/vue-ui/settings/ui-settings-subagent',
    'packages/client/ui-settings-web-search': 'packages/vue-ui/settings/ui-settings-web-search',
    'packages/client/ui-account-notifications': 'packages/vue-ui/plugins/ui-account-notifications',
    'packages/client/ui-agent-preset': 'packages/vue-ui/plugins/ui-agent-preset',
    'packages/client/ui-agent-team': 'packages/vue-ui/plugins/ui-agent-team',
    'packages/client/ui-approval': 'packages/vue-ui/plugins/ui-approval',
    'packages/client/ui-brand-official': 'packages/vue-ui/plugins/ui-brand-official',
    'packages/client/ui-commands': 'packages/vue-ui/plugins/ui-commands',
    'packages/client/ui-connector-account': 'packages/vue-ui/plugins/ui-connector-account',
    'packages/client/ui-context-menu': 'packages/vue-ui/plugins/ui-context-menu',
    'packages/client/ui-deliverables': 'packages/vue-ui/plugins/ui-deliverables',
    'packages/client/ui-entry-customization': 'packages/vue-ui/plugins/ui-entry-customization',
    'packages/client/ui-goal': 'packages/vue-ui/plugins/ui-goal',
    'packages/client/ui-input-trigger': 'packages/vue-ui/plugins/ui-input-trigger',
    'packages/client/ui-jobs': 'packages/vue-ui/plugins/ui-jobs',
    'packages/client/ui-model-selection': 'packages/vue-ui/plugins/ui-model-selection',
    'packages/client/ui-permission-presets': 'packages/vue-ui/plugins/ui-permission-presets',
    'packages/client/ui-plan': 'packages/vue-ui/plugins/ui-plan',
    'packages/client/ui-plugin-manager': 'packages/vue-ui/plugins/ui-plugin-manager',
    'packages/client/ui-plugin-market': 'packages/vue-ui/plugins/ui-plugin-market',
    'packages/client/ui-schedule': 'packages/vue-ui/plugins/ui-schedule',
    'packages/client/ui-secret-mask': 'packages/vue-ui/plugins/ui-secret-mask',
    'packages/client/ui-shortcuts': 'packages/vue-ui/plugins/ui-shortcuts',
    'packages/client/ui-skill': 'packages/vue-ui/plugins/ui-skill',
    'packages/client/ui-subagent': 'packages/vue-ui/plugins/ui-subagent',
    'packages/client/ui-tool': 'packages/vue-ui/plugins/ui-tool',
    'packages/client/ui-user-questions': 'packages/vue-ui/plugins/ui-user-questions',
    'packages/client/ui-workflow-run': 'packages/vue-ui/plugins/ui-workflow-run',
}


def local_path(path):
    """Map an upstream path to its current local path in the dsh-vue layout."""
    for upstream_pkg, local_pkg in UPSTREAM_TO_LOCAL_PACKAGES.items():
        if path == upstream_pkg or path.startswith(upstream_pkg + '/'):
            return local_pkg + path[len(upstream_pkg):]
    return path


def validate_sha(value):
    """Require the caller's literal full lowercase commit ID before Git sees it."""
    if not re.fullmatch(r'[0-9a-f]{40}', value):
        raise ValueError('Revision must be a literal full lowercase 40-character commit SHA')
    return value


def strategy(path):
    """Classify responsibility, not whether a change is safe to accept."""
    if path in CONTRACT_FILES or path.startswith(('packages/client/ui-slots/', 'packages/client/ui-renderer/')):
        return 'contract'
    if path.startswith(('docs/', 'website/', '.agents/', '.github/', '.gitlab')):
        return 'excluded'
    if '/src/client/' in path or path.startswith(('apps/web/', 'packages/client/web/', 'packages/client/ui-')):
        return 'behavior-only'
    if path.startswith('scripts/') or path.endswith(('vite.config.ts', 'tsdown.config.ts')):
        return 'independent'
    return 'passthrough'


def parse_changes(raw):
    """Parse --no-renames --name-status -z output without splitting path whitespace."""
    if not raw:
        return []
    if not raw.endswith(b'\0'):
        raise ValueError('Truncated Git change list')
    fields = raw[:-1].split(b'\0')
    if len(fields) % 2:
        raise ValueError('Unpaired Git change fields')
    result = []
    for index in range(0, len(fields), 2):
        status, path = fields[index].decode('ascii'), fields[index + 1].decode('utf-8')
        if status not in {'A', 'M', 'D', 'T'} or not path:
            raise ValueError('Unexpected Git change record')
        result.append((status, path))
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', required=True, type=Path)
    parser.add_argument('--from-sha', required=True, type=validate_sha)
    parser.add_argument('--to-sha', required=True, type=validate_sha)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    for value in (args.from_sha, args.to_sha):
        subprocess.run(['git', '-C', str(args.repo), 'cat-file', '-e', value + '^{commit}'], check=True)
    raw = subprocess.check_output(['git', '-C', str(args.repo), 'diff', '--no-renames',
                                   '--name-status', '-z', args.from_sha, args.to_sha, '--'])
    entries = [{
        'status': status,
        'path': path,
        'localPath': local_path(path),
        'strategy': strategy(path),
        'disposition': 'review-required',
    } for status, path in parse_changes(raw)]
    report = {
        'schemaVersion': 1, 'from': args.from_sha, 'to': args.to_sha,
        'changeCount': len(entries), 'byStrategy': dict(sorted(Counter(e['strategy'] for e in entries).items())),
        'acceptance': 'analysis-only; no integration or compatibility claim', 'changes': entries,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({key: value for key, value in report.items() if key != 'changes'}, ensure_ascii=False))


if __name__ == '__main__':
    main()
