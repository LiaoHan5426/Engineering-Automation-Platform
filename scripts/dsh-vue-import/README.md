# Audited DSH Vue source preparation

```bash
python -m unittest discover -s scripts/dsh-vue-import -v
python scripts/dsh-vue-import/import_source.py \
  --official H:/developerTools/ai/Hermes/data/cache/scratch/dsh-vue-upstream-20261208 \
  --reference J:/Code/Engineering-Automation-Platform/dsh-personal \
  --destination J:/Code/EAP-dsh-vue-candidate-20261208/frontend
```

The destination must be absent or empty and must not overlap either source.
Default official pin: `ca33fd6843b205e279c7ccb6cb73a472c78f5760`.
`--expected-sha` permits an explicit full SHA for future reviewed revisions and fixture tests.
No fetch, install, frontend replacement, backend deletion, commit, or push occurs.

## Ownership and bytes

Official source is enumerated from the clean checkout's Git index and read from
Git blobs, preserving canonical repository bytes without Windows checkout EOL
conversion. Reference source is enumerated from its parent Git index using the
exact nested prefix. Only selected regular tracked worktree files are read;
untracked reference edits are intentionally not included. Selected local tracked
edits are included and bound by content SHA256 rather than claimed as commit bytes.

`source-ownership.json` records every output and removed obsolete build entrance:
path, official SHA256, reference SHA256, output SHA256, strategy, exact selector
reason. Official-only entries have null reference SHA256. Added reference files
have null official SHA256. Deleted build entrances have null output SHA256.
Every output is read back and verified before reporting success. No timestamps or
absolute machine paths occur in the manifest; identical sources reproduce it.

## Deliberately bounded overlay

The explicit selector is in `import_source.py`; it does not invoke a codemod or
invent source. It allows Vue UI packages/web app, browser client faces of the
named experimental/extension packages, client tests, the Vue test harness, listed
build scripts, workspace manifests/lockfile, and Vite+/TypeScript configuration.
Package names cannot change. Old tsdown entrances are removed only where a
selected Vite+ replacement exists.

Host/runtime sources remain official. Specific reviewed exceptions are the store
selector contract, session projection selector signatures, remote-access selector
augmentation, Typert pack plugin type adapter, and rrule CJS/ESM interop adapter.
The two reference-only settings feature packages absent from the official product
composition are excluded rather than silently added. Existing UI host entries and the dockkit pure engine stay
official; `core/agent/src/types.ts`, `workflow/workflow-ptc/src/guest-source.ts`,
and `client/store/src/index.ts` are not reference overlays.

## Limitations / build handoff

- This prepares source, not a verified runnable frontend. Install, native build,
  Typert generation, Vue compilation, browser interaction acceptance, and runtime
  checks belong to the candidate-build phase before replacing the real frontend.
- `.env`, dependency/output directories (`node_modules`, `lib`, `dist`, etc.)
  are excluded before content access. Generated API UI declarations in `lib` must
  be regenerated from source; no old generated files are imported.
- Old root/docs/site/agent/CI documentation is omitted; package-owned runtime
  Markdown assets (including skills), recorded test goldens, READMEs and license
  material remain. Do not classify a file as documentation solely by `.md` suffix.
  Some upstream documentation verification commands therefore
  are not usable as-is. If an actual build needs a docs-owned input, add that
  exact official path to a reviewed exception rather than copying reference docs.
- Git symlinks are not dereferenced or synthesized on Windows: official symlinks
  are listed as `unsupported-git-symlink`; selected reference links are rejected.
  This omits three otherwise-selected upstream test-fixture links, not production
  runtime files. Full upstream fixture suites may need a later explicit solution.
- Build metadata is selected across official package paths, but non-browser src
  is not broadly selected. Missing build helpers should be added as exact paths
  after a reproducible build failure; do not widen to whole reference directories.
- Source path modes and links are validated before destination writes. A disk or
  permission failure during output can leave a partial destination; inspect and
  remove that scratch destination explicitly before retrying.
