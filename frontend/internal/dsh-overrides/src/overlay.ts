import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  globSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import ts from "typescript";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readJSON } from "@eap/node-utils";
import { FRONTEND_ROOT, HARNESS_DIR, UPSTREAM_LOCK } from "./paths.ts";
import { reviewBase, readMigration } from "./policy.ts";
import { inventory as packageInventory } from "./catalog-delta.ts";
import { testSourceResolver } from "./test-paths.ts";
import { readBlob, readBlobs } from "./git-blobs.ts";
import { adaptSource, type SourceRules } from "./source-adaptation.ts";

type BlobId = string | null;
interface Review {
  path: string;
  before: BlobId;
  after: BlobId;
  testImports?: Record<string, string>;
  restoreTest?: boolean;
  addIfMissing?: boolean;
  reason?: string;
  fixture?: { reuse: string } | { unusedAlias: string };
}

/** An import adaptation follows the reviewed blob lineage, not a reusable filename. */
export function testMappings(
  history: readonly Review[],
  path: string,
  before: BlobId,
  review: Review | undefined,
) {
  const seen = new Set<string>();
  let previous: Review["testImports"];
  let cursor = before;
  while (cursor !== null) {
    if (seen.has(cursor)) throw new Error(`Cyclic test mapping history: ${path}`);
    seen.add(cursor);
    const matches = history.filter((item) => item.path === path && item.after === cursor);
    if (matches.length > 1) throw new Error(`Ambiguous test mapping history: ${path}`);
    const item = matches[0];
    if (!item) break;
    if (item.testImports) {
      previous = item.testImports;
      break;
    }
    cursor = item.before;
  }
  return { previous, next: review?.testImports ?? previous };
}

export function mapTestImports(source: string, aliases: Record<string, string>) {
  const file = ts.createSourceFile("test.tsx", source, ts.ScriptTarget.Latest);
  const edits: { start: number; end: number; value: string }[] = [];
  function visit(node: import("typescript").Node) {
    const spec =
      ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
        ? node.moduleSpecifier
        : ts.isCallExpression(node) &&
            (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
              (ts.isPropertyAccessExpression(node.expression) &&
                node.expression.name.text === "resolve" &&
                ts.isMetaProperty(node.expression.expression) &&
                node.expression.expression.keywordToken === ts.SyntaxKind.ImportKeyword &&
                node.expression.expression.name.text === "meta"))
          ? node.arguments[0]
          : undefined;
    if (spec && ts.isStringLiteral(spec) && Object.hasOwn(aliases, spec.text)) {
      const value = aliases[spec.text];
      if (!value || !/^[@\w./-]+$/.test(value)) throw new Error(`Invalid test import: ${value}`);
      edits.push({ start: spec.getStart(file) + 1, end: spec.end - 1, value });
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  for (const { start, end, value } of edits.toReversed())
    source = source.slice(0, start) + value + source.slice(end);
  return source;
}

export function approvedUpdate(
  review: Review,
  path: string,
  before: BlobId,
  after: BlobId,
  local: BlobId,
  expected: BlobId = before,
) {
  return (
    review.path === path &&
    review.before === before &&
    review.after === after &&
    before !== after &&
    local === expected
  );
}

// A portability hint only: DOM events lack React's act wrapper, so never auto-rewrite.
function onlyDomHelpers(source: string, occurrences: number) {
  const file = ts.createSourceFile("test.tsx", source, ts.ScriptTarget.Latest);
  const hasJsx = (node: ts.Node): boolean =>
    ts.isJsxElement(node) ||
    ts.isJsxSelfClosingElement(node) ||
    ts.isJsxFragment(node) ||
    !!ts.forEachChild(node, hasJsx);
  if (hasJsx(file)) return false;
  const named = file.statements.filter((stmt) => {
    if (
      !ts.isImportDeclaration(stmt) ||
      !ts.isStringLiteral(stmt.moduleSpecifier) ||
      stmt.moduleSpecifier.text !== "@testing-library/react"
    )
      return false;
    const clause = stmt.importClause;
    const bindings = clause?.namedBindings;
    return (
      !clause?.name &&
      !clause?.isTypeOnly &&
      bindings &&
      ts.isNamedImports(bindings) &&
      bindings.elements.length > 0 &&
      bindings.elements.every(
        (item) =>
          !item.isTypeOnly &&
          ["fireEvent", "waitFor"].includes((item.propertyName ?? item.name).text),
      )
    );
  });
  return named.length === occurrences;
}

export function classifyTest(
  source: string,
  resolves: (name: string, occurrences: number) => boolean,
  missing?: Set<string>,
) {
  const imports = ts.preProcessFile(source, true, true).importedFiles.map((item) => item.fileName);
  const react = imports.filter((name) =>
    /^(?:react(?:-dom|-test-renderer)?|@testing-library\/react|@deepseek-ai\/dsh-client-ui-react)(?:\/|$)/.test(
      name,
    ),
  );
  if (react.length) {
    if (
      react.every((name) => name === "@testing-library/react") &&
      onlyDomHelpers(source, react.length)
    )
      return "port-dom";
    return "port-react";
  }
  const counts = new Map<string, number>();
  for (const name of imports) counts.set(name, (counts.get(name) ?? 0) + 1);
  const unresolved = [...counts.keys()].filter((name) => !resolves(name, counts.get(name)!));
  for (const name of unresolved) missing?.add(name);
  return unresolved.length ? "missing-import" : "candidate";
}

// New overlays have no install yet. Require an existing owner with the same
// registry range and a resolvable root; never borrow subpaths or DSH packages.
export function splitTestImports(
  root: string,
  pkg: string,
  owners: Iterable<string>,
  source: string,
) {
  const deps = (dir: string): Record<string, string> =>
    JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8")).devDependencies ?? {};
  const declared = deps(pkg);
  const remaining = new Set(
    ts
      .preProcessFile(source, true, true)
      .importedFiles.map((item) => item.fileName)
      .filter(
        (name) =>
          /^(?:@[\w.-]+\/)?[\w-][\w.-]*$/.test(name) &&
          !name.startsWith("@deepseek-ai/") &&
          /^[~^]?\d+\.\d+\.\d+$/.test(declared[name] ?? ""),
      ),
  );
  const pending = new Set<string>();
  for (const owner of owners) {
    if (!remaining.size) break;
    const existing = deps(owner);
    const resolver = createRequire(join(root, owner, "package.json"));
    for (const name of remaining) {
      if (existing[name] !== declared[name]) continue;
      try {
        const installed = realpathSync(join(root, owner, "node_modules", name));
        if (!realpathSync(resolver.resolve(name)).startsWith(installed + sep)) continue;
        if (JSON.parse(readFileSync(join(installed, "package.json"), "utf8")).name !== name)
          continue;
      } catch {
        continue;
      }
      pending.add(name);
      remaining.delete(name);
    }
  }
  return pending;
}

export function classifyPlannedTest(
  path: string,
  source: string,
  planned: ReadonlyMap<string, boolean>,
  missing?: Set<string>,
  sourcePath = testSourceResolver(FRONTEND_ROOT),
  pendingImports?: ReadonlySet<string>,
) {
  const require = createRequire(path);
  let parsed: import("typescript").SourceFile | undefined;
  const ast = () => (parsed ??= ts.createSourceFile(path, source, ts.ScriptTarget.Latest));
  const status = classifyTest(
    source,
    (name, occurrences) => {
      const alias = sourcePath(name);
      if (alias) return planned.get(alias) ?? true;
      if (name.startsWith(".")) {
        const available = planned.get(resolve(dirname(path), name));
        if (available !== undefined) return available;
      }
      try {
        return planned.get(require.resolve(name)) ?? true;
      } catch {
        if (pendingImports?.has(name)) return true;
        if (name.startsWith(".") || !source.includes("type")) return false;
        // A second use (including require or dynamic import) must not borrow a type-only export.
        const erased = ast().statements.filter(
          (stmt) =>
            ((ts.isImportDeclaration(stmt) && stmt.importClause?.isTypeOnly) ||
              (ts.isExportDeclaration(stmt) && stmt.isTypeOnly)) &&
            stmt.moduleSpecifier &&
            ts.isStringLiteral(stmt.moduleSpecifier) &&
            stmt.moduleSpecifier.text === name,
        );
        if (erased.length !== occurrences) return false;
        const resolved = ts.resolveModuleName(
          name,
          path,
          { moduleResolution: ts.ModuleResolutionKind.Bundler },
          ts.sys,
        ).resolvedModule;
        return (
          !!resolved &&
          /\.d\.[cm]?ts$/.test(resolved.resolvedFileName) &&
          planned.get(resolved.resolvedFileName) !== false
        );
      }
    },
    missing,
  );
  // An eager file read needs the exact resource, not Node's module extension fallback.
  if (
    status !== "port-react" &&
    status !== "port-dom" &&
    source.includes("readFileSync") &&
    source.includes("import.meta")
  ) {
    let absent = false;
    function visit(node: ts.Node): void {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === "readFileSync"
      ) {
        const arg = node.arguments[0];
        if (
          arg &&
          ts.isNewExpression(arg) &&
          ts.isIdentifier(arg.expression) &&
          arg.expression.text === "URL"
        ) {
          const [name, base] = arg.arguments ?? [];
          if (
            name &&
            ts.isStringLiteralLike(name) &&
            /^\.\.?\//.test(name.text) &&
            base &&
            ts.isPropertyAccessExpression(base) &&
            base.name.text === "url" &&
            ts.isMetaProperty(base.expression) &&
            base.expression.keywordToken === ts.SyntaxKind.ImportKeyword &&
            base.expression.name.text === "meta"
          ) {
            const target = fileURLToPath(new URL(name.text, pathToFileURL(path)));
            if (!(planned.get(target) ?? lstatSync(target, { throwIfNoEntry: false })?.isFile())) {
              absent = true;
              missing?.add(name.text);
            }
          }
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(ast());
    if (absent) return "missing-import";
  }
  if (status !== "candidate" || !/\.[jt]sx$/.test(path)) return status;
  // Automatic JSX runtimes need no explicit React import. A .tsx suffix alone
  // is not evidence: many Vue tests use render functions in TSX files.
  return containsJsx(ast()) ? "review-jsx" : status;
}

function containsJsx(node: import("typescript").Node): boolean {
  return (
    ts.isJsxElement(node) ||
    ts.isJsxSelfClosingElement(node) ||
    ts.isJsxFragment(node) ||
    ts.forEachChild(node, containsJsx) === true
  );
}

const canonical = (name: string) => (ts.sys.useCaseSensitiveFileNames ? name : name.toLowerCase());

// Limit semantic checks to this consumer and its direct fixture; never load the workspace graph.
function contractErrors(path: string, source: string, fixture: string, text: string) {
  const options = {
    noLib: true,
    allowJs: true,
    checkJs: true,
    target: ts.ScriptTarget.Latest,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    module: ts.ModuleKind.ESNext,
  };
  const host = ts.createCompilerHost(options);
  const files = new Map([
    [canonical(path), source],
    [canonical(fixture), text],
  ]);
  host.getSourceFile = (name) => {
    const value = files.get(canonical(resolve(name)));
    return value === undefined ? undefined : ts.createSourceFile(name, value, options.target, true);
  };
  host.resolveModuleNames = (names, from) =>
    names.map((name) => {
      if (!name.startsWith(".")) return undefined;
      const mod = ts.resolveModuleName(name, from, options, ts.sys).resolvedModule;
      return mod && files.has(canonical(resolve(mod.resolvedFileName))) ? mod : undefined;
    });
  const program = ts.createProgram([path], options, host);
  return program
    .getSemanticDiagnostics(program.getSourceFile(path)!)
    .filter((d) => [2305, 2459, 2554, 2724].includes(d.code))
    .map((d) => `TS${d.code}@${d.start}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`);
}

/** A retained Vue consumer may not appear in either upstream Git inventory. */
export function retainedImports(root: string, pending: readonly (Review & { content?: string })[]) {
  const removed = new Map<string, string>();
  const updates = new Map<string, (typeof pending)[number]>();
  const affected = new Set<string>();
  const replacing = new Map<string, (typeof pending)[number]>();
  for (const item of pending) {
    replacing.set(join(root, item.path), item);
    if (item.after !== null && !item.path.includes("/tests/")) continue;
    const key = canonical(join(root, item.path));
    if (item.after === null) removed.set(key, item.path);
    else if (item.before !== null) updates.set(key, item);
    else continue;
    affected.add(item.path.split("/", 2).join("/"));
  }
  const errors: string[] = [];
  if (!removed.size && !updates.size) return errors;
  const cache = ts.createModuleResolutionCache(root, canonical);
  const options = { moduleResolution: ts.ModuleResolutionKind.Bundler, allowJs: true };
  for (const pkg of affected) {
    for (const entry of globSync(
      "{src,tests,test,__tests__}/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
      { cwd: join(root, pkg) },
    )) {
      const local = `${pkg}/${entry.replaceAll("\\", "/")}`;
      const path = checkedPath(root, local);
      const replacement = replacing.get(path);
      if (
        replacement?.after === null ||
        (replacement && !removed.size) ||
        !lstatSync(path).isFile()
      )
        continue;
      const source = replacement
        ? (replacement.content ?? git("cat-file", "blob", replacement.after!))
        : readFileSync(path, "utf8");
      const { importedFiles } = ts.preProcessFile(source, true, true);
      const seen = new Set<string>();
      for (const { fileName } of importedFiles) {
        if (!fileName.startsWith(".")) continue;
        const direct = canonical(resolve(dirname(path), fileName));
        const target = removed.has(direct)
          ? direct
          : ts.resolveModuleName(fileName, path, options, ts.sys, cache).resolvedModule
              ?.resolvedFileName;
        const resolved = target && removed.get(canonical(resolve(target)));
        if (resolved) errors.push(`retained import: ${local} -> ${resolved}`);
        if (replacement) continue; // Planned test contracts are checked separately.
        const update = target && updates.get(canonical(resolve(target)));
        if (!update || seen.has(update.path)) continue;
        seen.add(update.path);
        const fixture = checkedPath(root, update.path);
        const check = (text: string) => contractErrors(path, source, fixture, text);
        const next = check(update.content ?? git("cat-file", "blob", update.after!));
        if (!next.length) continue;
        const prior = new Set(check(readFileSync(fixture, "utf8")));
        for (const error of next)
          if (!prior.has(error))
            errors.push(`retained contract: ${local} -> ${update.path}: ${error}`);
      }
    }
  }
  return errors;
}

function checkedPath(root: string, local: string) {
  let path = root;
  if (!lstatSync(root).isDirectory()) throw new Error(`Unsafe root: ${root}`);
  for (const segment of local.split("/")) {
    if (!/^[\w.-]+$/.test(segment) || segment === ".." || segment === ".")
      throw new Error(`Unsafe segment: ${segment}`);
    path = join(path, segment);
    if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink())
      throw new Error(`Linked path: ${path}`);
  }
  return path;
}
const metadataPath = /^locale\/[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*\.json$/;

const literal = (s: unknown) => typeof s === "string" && !!s.trim() && !/[{}<>\r\n]/.test(s);

/** Canonical JSON also excludes duplicate keys hidden by JSON.parse. */
export function isPluginMetadata(text: string) {
  try {
    const value = JSON.parse(text);
    return (
      typeof value?.meta === "object" &&
      value.meta !== null &&
      Object.keys(value).length === 1 &&
      Object.keys(value.meta).length === 2 &&
      literal(value.meta.title) &&
      literal(value.meta.description) &&
      text.trim() === JSON.stringify(value, null, 2)
    );
  } catch {
    return false;
  }
}

export function overlayAction(old: BlobId, next: BlobId, local: BlobId) {
  if (local === next) return "current";
  if (local === null) return old === null ? "addition" : "omitted";
  if (local !== old) return "review";
  return next === null ? "remove" : "update";
}

function git(...args: string[]) {
  return execFileSync("git", args, {
    cwd: HARNESS_DIR,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
}

function commit(ref: string) {
  return git("rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`).trim();
}
function inventory(sha: string) {
  const files = new Map<string, string>();
  for (const row of git("ls-tree", "-rz", sha, "--", "packages/").split("\0")) {
    const entry = /^100(?:644|755) blob (\w+)\tpackages\/(.+)$/s.exec(row);
    if (entry?.[1] && entry[2]) files.set(entry[2], entry[1]);
  }
  return files;
}

function localId(path: string) {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isFile()) return "non-regular";
  const data = readFileSync(path);
  const bytes = data.includes(0) ? data : Buffer.from(data.toString().replaceAll("\r\n", "\n"));
  return blobId(bytes);
}

export function fixtureDisposition(root: string, review: Review) {
  const { fixture, path, after } = review;
  const helper = /^[\w-]+\/[\w-]+\/tests\/[\w-]+\.ts$/;
  if (
    !fixture ||
    Object.keys(fixture).length !== 1 ||
    !helper.test(path) ||
    review.before !== null ||
    !after ||
    !review.reason?.trim() ||
    review.restoreTest ||
    review.testImports ||
    review.addIfMissing ||
    localId(join(root, path)) !== null
  )
    throw new Error(`Invalid fixture exception: ${path}`);
  if ("reuse" in fixture) {
    if (!helper.test(fixture.reuse) || localId(join(root, fixture.reuse)) !== after)
      throw new Error(`Shared fixture mismatch: ${path}`);
    return "shared";
  }
  if (
    !/^@deepseek-ai\/dsh-[\w-]+\/remote$/.test(fixture.unusedAlias) ||
    readFileSync(join(dirname(root), "vitest.config.ts"), "utf8").includes(fixture.unusedAlias)
  )
    throw new Error(`Invalid or active fixture alias in use: ${path}`);
  return "unused-alias";
}

function isTestPath(relative: string) {
  return /^(tests?|__tests__)\/|\.(test|spec)\.[cm]?[jt]sx?$/.test(relative);
}

function blobId(bytes: Buffer) {
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

function overlayRefs(args: string[]) {
  const seen = new Set<string>();
  const refs: string[] = [];
  let from: string | undefined;
  let tag: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (!arg.startsWith("-") && arg.trim()) {
      refs.push(arg);
      continue;
    }
    if (seen.has(arg)) throw new Error(`overlays: duplicate option ${arg}`);
    seen.add(arg);
    if (arg === "--from" || arg === "--tag") {
      const value = args[++i];
      if (!value?.trim() || value.startsWith("-"))
        throw new Error(`overlays: missing ref for ${arg}`);
      if (arg === "--from") from = value;
      else tag = value;
    } else if (!["--check", "--write", "--details"].includes(arg)) {
      throw new Error(`overlays: unknown option ${arg}`);
    }
  }
  if (seen.has("--check") && seen.has("--write"))
    throw new Error("overlays: --check and --write are mutually exclusive");
  if (refs.length) {
    if (refs.length !== 2 || from || tag || seen.has("--write"))
      throw new Error(
        "overlays: use <from> <to> for read-only comparison or explicit --from and --tag",
      );
    [from, tag] = refs;
  }
  return { from, tag };
}

export function checkRetainedTest(before: string, after: string, reason: string) {
  if (typeof reason !== "string" || !reason.trim() || !after.trim() || before === after)
    throw new Error("Expected a reason and a nonempty test update");
  const lines = before.split("\n");
  let cursor = 0;
  for (const line of after.split("\n")) {
    const index = lines.indexOf(line, cursor);
    if (index < 0) throw new Error("Retained tests only support deleted lines");
    cursor = index + 1;
  }
}

export function runOverlays(
  args: string[],
  pendingImports?: ReadonlyMap<string, ReadonlySet<string>>,
) {
  const refs = overlayRefs(args);
  if (pendingImports?.size && args.includes("--write"))
    throw new Error("Cannot write overlays with deferred imports");
  const lock = readJSON<{
    importedCommit: string;
    acceptedCommit?: string;
    migrationManifest: string;
    mirroredTestImports?: Record<string, string>;
  }>(UPSTREAM_LOCK);
  const {
    overlayAliases,
    upgradeDispositions,
    testBatches = [],
    sourceBatches = [],
  } = readMigration<{
    sourceBatches?: {
      from: string;
      to: string;
      paths: string[];
      preserve?: Record<string, SourceRules>;
    }[];
    testBatches?: {
      from: string;
      to: string;
      packages: string[];
      paths?: string[];
      skipReactAdditions?: boolean;
      retainAssertions?: Record<string, string>;
      additionsOnly?: boolean;
    }[];
    overlayAliases: Record<string, string>;
    upgradeDispositions: Review[];
  }>(lock);
  const from = commit(refs.from ?? reviewBase(lock));
  const to = commit(refs.tag ?? "HEAD");
  let old = inventory(from);
  const next = inventory(to);
  // Project historical blobs onto the new directory only for unambiguous
  // package identities. A reused directory is not a rename.
  const moves = new Map<string, string>();
  const replacements = new Map<string, string>();
  if (from !== to) {
    const previous = packageInventory(from);
    const current = packageInventory(to);
    const names = new Map(current.map((item) => [item.directory, item.name]));
    for (const { name, directory } of previous) {
      if (name && names.has(directory) && names.get(directory) !== name)
        replacements.set(directory, `${name} -> ${names.get(directory)}`);
      if (!name || next.has(`${directory}/package.json`)) continue;
      const matches = current.filter((item) => item.name === name);
      const target = matches[0]?.directory;
      if (
        !target ||
        matches.length !== 1 ||
        previous.filter((item) => item.name === name).length !== 1 ||
        old.has(`${target}/package.json`)
      )
        continue;
      moves.set(directory, target);
    }
    if (moves.size)
      old = new Map(
        [...old].map(([file, id]) => {
          const key = file.split("/", 2).join("/");
          const target = moves.get(key);
          return [target ? target + file.slice(key.length) : file, id];
        }),
      );
  }
  const root = join(FRONTEND_ROOT, "dsh-packages");
  const packages = new Map<string, string>();
  const blocked: string[] = [];
  for (const file of globSync("*/*/package.json", { cwd: root })) {
    const local = file.replaceAll("\\", "/").split("/").slice(0, 2).join("/");
    const upstream = overlayAliases[local] ?? local;
    if (packages.has(upstream)) throw new Error(`Duplicate mapping: ${upstream}`);
    packages.set(upstream, local);
    if (replacements.has(upstream))
      blocked.push(`package identity changed: ${upstream} ${replacements.get(upstream)}`);
    if (moves.has(upstream))
      blocked.push(`update overlayAliases: ${local} -> ${moves.get(upstream)}`);
    else if (!next.has(`${upstream}/package.json`))
      blocked.push(`review missing package: ${local} -> ${upstream}`);
  }
  if (!packages.size) throw new Error("No Vue packages found");
  // Expand reviewed commit pairs before resolving imports so sibling fixtures
  // participate in exactly the same preflight as individual dispositions.
  const selected = new Map<string, (typeof testBatches)[number]>();
  const retained = new Map<string, string>();
  const unmatched = new Set<string>();
  for (const batch of testBatches) {
    if (batch.from !== from || batch.to !== to) continue;
    if (
      batch.paths !== undefined &&
      (!Array.isArray(batch.paths) ||
        !batch.paths.length ||
        batch.paths.some(
          (scope) =>
            typeof scope !== "string" ||
            !scope.startsWith("tests/") ||
            scope.includes("\\") ||
            scope.includes("//") ||
            /\/(?:\.|\.\.)(?:\/|$)/.test(scope),
        ))
    )
      throw new Error("Invalid test paths: expected exact tests/ files or directories ending in /");
    for (const pkg of batch.packages) {
      if (selected.has(pkg)) throw new Error(`Duplicate test batch: ${pkg}`);
      for (const [file, reason] of Object.entries(batch.retainAssertions ?? {})) {
        if (
          !batch.paths?.includes(file) ||
          !/\.spec\.[cm]?[jt]sx?$/.test(file) ||
          batch.additionsOnly
        )
          throw new Error(`Expected exact retained test path: ${file}`);
        retained.set(`${pkg}/${file}`, reason);
      }
      for (const scope of batch.paths ?? []) unmatched.add(`${pkg}/${scope}`);
      selected.set(pkg, batch);
    }
  }
  const skipped = new Set<string>();
  const planned = new Map<string, boolean>();
  const files = new Set([...old.keys(), ...next.keys()]);
  // Only reviewed source trees participate. Never infer deletion approval from
  // directory membership: Vue consumers may still depend on retired modules.
  const sourcePaths = new Set<string>();
  const preserved = new Map<string, SourceRules>();
  for (const batch of sourceBatches) {
    if (batch.from !== from || batch.to !== to) continue;
    for (const [path, rules] of Object.entries(batch.preserve ?? {})) {
      if (!batch.paths.includes(path) || path.endsWith("/"))
        throw new Error(`Expected exact source path: ${path}`);
      preserved.set(path, rules);
    }
    for (const scope of batch.paths) {
      let matched = false;
      for (const file of files) {
        const key = file.split("/", 2).join("/");
        const pkg = packages.get(key);
        const relative = file.slice(key.length + 1);
        if (!pkg || !relative.startsWith("src/") || !scope.startsWith(`${pkg}/src/`)) continue;
        const path = `${pkg}/${relative}`;
        if (scope.endsWith("/") ? !path.startsWith(scope) : path !== scope) continue;
        const before = old.get(file) ?? null;
        const after = next.get(file) ?? null;
        if (
          before === after ||
          !/\.[cm]?ts$/.test(path) ||
          /(?:\.(?:spec|test)\.[cm]?ts$|\/(?:tests?|__tests__)\/)/.test(relative)
        )
          continue;
        matched = true;
        if (sourcePaths.has(path)) throw new Error(`Overlapping source batches: ${path}`);
        sourcePaths.add(path);
        if (
          upgradeDispositions.some(
            (item) => item.path === path && item.before === before && item.after === after,
          )
        )
          continue;
        if (!after) {
          if (localId(join(root, path)) !== null)
            blocked.push(`source removal requires explicit disposition: ${path}`);
          continue;
        }
        upgradeDispositions.push({ path, before, after });
      }
      if (!matched) throw new Error(`No changed TypeScript source in scope: ${scope}`);
    }
  }
  const ids = new Set<string>();
  for (const file of files) {
    const before = old.get(file),
      after = next.get(file);
    if (before === after) continue;
    const key = file.split("/", 2).join("/");
    const pkg = packages.get(key);
    if (!pkg) continue;
    const relative = file.slice(key.length + 1);
    if (
      !(before && after && metadataPath.test(relative)) &&
      (!/\.[cm]?[jt]sx?$/.test(file) ||
        (!isTestPath(relative) && !sourcePaths.has(`${pkg}/${relative}`)))
    )
      continue;
    if (before) ids.add(before);
    if (after) ids.add(after);
  }
  const blobs = readBlobs(ids);
  const textOf = (id: string) => blobs.get(id) ?? git("cat-file", "blob", id);
  if (selected.size) {
    const known = new Set(packages.values());
    for (const pkg of selected.keys())
      if (!known.has(pkg)) throw new Error(`Unknown test package: ${pkg}`);
    for (const file of files) {
      const key = file.split("/", 2).join("/");
      const pkg = packages.get(key);
      const relative = file.slice(key.length + 1);
      if (!pkg || !selected.has(pkg) || !/^tests\/.*\.[cm]?[jt]sx?$/.test(relative)) continue;
      const batch = selected.get(pkg)!;
      if (batch.additionsOnly === true && old.has(file)) continue;
      if (batch.paths) {
        if (old.get(file) === next.get(file)) continue;
        const scopes = batch.paths.filter((scope) =>
          scope.endsWith("/") ? relative.startsWith(scope) : relative === scope,
        );
        if (!scopes.length) continue;
        for (const scope of scopes) unmatched.delete(`${pkg}/${scope}`);
      }
      const path = `${pkg}/${relative}`;
      const before = old.get(file) ?? null;
      const after = next.get(file) ?? null;
      if (retained.has(path)) {
        if (
          !before ||
          !after ||
          upgradeDispositions.some(
            (item) => item.path === path && item.before === before && item.after === after,
          )
        )
          throw new Error(`Invalid retained test update: ${path}`);
        checkRetainedTest(textOf(before), textOf(after), retained.get(path)!);
        continue;
      }
      if (
        before === after ||
        upgradeDispositions.some(
          (item) => item.path === path && item.before === before && item.after === after,
        )
      )
        continue;
      // Only absent additions can be skipped. Existing Vue ports and updates
      // must still go through conflict detection, even when upstream uses React.
      if (
        batch.skipReactAdditions === true &&
        before === null &&
        after &&
        localId(join(root, path)) === null &&
        classifyTest(textOf(after), () => true) === "port-react"
      ) {
        skipped.add(path);
        planned.set(join(root, path), false);
        process.stdout.write(`skip React addition: ${path}\n`);
        continue;
      }
      // Mapped files need a persistent lineage entry for subsequent upgrades.
      if (testMappings(upgradeDispositions, path, before, undefined).previous) {
        blocked.push(`mapped test requires explicit disposition: ${path}`);
        continue;
      }
      upgradeDispositions.push({ path, before, after });
    }
  }
  if (unmatched.size) throw new Error(`No changed test in scope: ${[...unmatched].join(", ")}`);
  const counts: Record<string, number> = {};
  const sourcePath = testSourceResolver(FRONTEND_ROOT);
  const pending: (Review & { content?: string })[] = [];
  const restores = new Set<string>();
  for (const [upstream, pkg] of packages) {
    for (const review of upgradeDispositions) {
      if (!review.path.startsWith(`${pkg}/`)) continue;
      const file = upstream + review.path.slice(pkg.length);
      const before = old.get(file) ?? null;
      const after = next.get(file) ?? null;
      if (review.restoreTest && after && review.after === after) {
        if (review.before !== null || !file.startsWith("tests/", upstream.length + 1))
          throw new Error(`Invalid test restoration: ${review.path}`);
        restores.add(file);
        planned.set(join(root, review.path), true);
      }
      if (before !== after && before === review.before && after === review.after) {
        planned.set(join(root, review.path), after !== null && !review.fixture);
      }
    }
  }
  for (const file of files) {
    if (old.get(file) === next.get(file) && !restores.has(file)) continue;
    const key = file.split("/", 2).join("/");
    const pkg = packages.get(key);
    if (!pkg) continue;
    const relative = file.slice(key.length + 1);
    const local = `${pkg}/${relative}`;
    const before = restores.has(file) ? null : (old.get(file) ?? null);
    const after = next.get(file) ?? null;
    const id = localId(join(root, local));
    let review = upgradeDispositions.find(
      (item) => item.path === local && item.before === before && item.after === after,
    );
    if (
      !review &&
      before &&
      after &&
      id === before &&
      metadataPath.test(relative) &&
      isPluginMetadata(textOf(before)) &&
      isPluginMetadata(textOf(after))
    ) {
      review = { path: local, before, after };
    }
    const kind = isTestPath(relative) ? "test" : "other";
    if (review?.fixture) {
      const label = `test:addition:${fixtureDisposition(root, review)}`;
      counts[label] = (counts[label] ?? 0) + 1;
      if (args.includes("--details"))
        process.stdout.write(
          `${label} ${local} ${before} ${after} reason=${JSON.stringify(review.reason)}\n`,
        );
      continue;
    }
    if (review?.testImports && kind !== "test") throw new Error(`Not a test: ${local}`);
    const mappings =
      kind === "test" ? testMappings(upgradeDispositions, local, before, review) : undefined;
    // Package tests share the mirror's runner aliases. Explicit per-blob ports
    // take precedence; an untouched original is also a valid migration base.
    if (mappings && /\.[cm]?[jt]sx?$/.test(relative) && lock.mirroredTestImports) {
      if (id !== before) mappings.previous ??= lock.mirroredTestImports;
      // A pristine target imported before runner normalization is already current.
      // Explicit reviewed mappings still take precedence over this default.
      if (id !== after) mappings.next ??= lock.mirroredTestImports;
    }
    let content =
      mappings?.next && after ? mapTestImports(textOf(after), mappings.next) : undefined;
    let expected =
      mappings?.previous && before
        ? blobId(Buffer.from(mapTestImports(textOf(before), mappings.previous)))
        : before;
    const rules = preserved.get(local);
    if (review?.addIfMissing === true) {
      if (!before || !after || !/^assets\/(?:[\w-]+\/)*[\w.-]+\.md$/u.test(relative))
        throw new Error(`Expected a reviewed Markdown asset update: ${local}`);
      if (id === null) expected = null;
    }
    if (rules) {
      if (!before || !after || !sourcePaths.has(local))
        throw new Error(`Not a source update: ${local}`);
      expected = blobId(Buffer.from(adaptSource(local, textOf(before), rules, "before")));
      content = adaptSource(local, textOf(after), rules, "after");
    }
    const target = content === undefined ? after : blobId(Buffer.from(content));
    const action = overlayAction(expected, target, id);
    const missing = new Set<string>();
    let deferred = review ? pendingImports?.get(file) : undefined;
    if (
      pendingImports &&
      !args.includes("--write") &&
      review &&
      kind === "test" &&
      action === "addition" &&
      after &&
      !old.has(`${key}/package.json`)
    ) {
      const owners = [...packages]
        .filter(([dir]) => old.has(`${dir}/package.json`))
        .map(([, dir]) => dir);
      deferred = new Set([
        ...(deferred ?? []),
        ...splitTestImports(root, pkg, owners, content ?? textOf(after)),
      ]);
    }
    const status =
      (kind === "test" || sourcePaths.has(local)) &&
      after &&
      (action === "addition" || action === "update") &&
      /\.[cm]?[jt]sx?$/.test(relative)
        ? classifyPlannedTest(
            join(root, local),
            content ?? textOf(after),
            planned,
            missing,
            sourcePath,
            deferred,
          )
        : undefined;
    const diagnostic = missing.size ? ` imports=${JSON.stringify([...missing])}` : "";
    if (review && action !== "current") {
      if (!approvedUpdate(review, local, before, after, id, expected))
        blocked.push(`local divergence: ${local}`);
      else if (status && status !== "candidate") blocked.push(`${status}: ${local}${diagnostic}`);
      else pending.push({ ...review, before: expected, content });
    }
    if (retained.has(local) && action !== "update")
      blocked.push(`retained test divergence: ${local}`);
    const label =
      retained.has(local) && action === "update"
        ? "test:update:retained-vue"
        : skipped.has(local)
          ? "test:addition:skipped-react"
          : `${kind}:${action}${status ? `:${status}` : ""}`;
    counts[label] = (counts[label] ?? 0) + 1;
    if (args.includes("--details"))
      process.stdout.write(
        `${label} ${local} ${before} ${after}${diagnostic}${retained.has(local) ? ` reason=${JSON.stringify(retained.get(local))}` : ""}\n`,
      );
  }
  blocked.push(...retainedImports(root, pending));
  if (blocked.length) {
    const reasons = new Map<string, number>();
    for (const message of blocked) {
      const reason = message.split(":", 1)[0]!;
      reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
    }
    const report = `overlay blockers: ${JSON.stringify(Object.fromEntries(reasons))}\n${blocked.join("\n")}`;
    if (args.includes("--write") || args.includes("--check")) throw new Error(report);
    process.stdout.write(`${report}\n`);
  }
  const checkTarget = (item: Review) => {
    const path = checkedPath(root, item.path);
    if (localId(path) !== item.before || (item.before !== null && lstatSync(path).nlink !== 1))
      throw new Error(`Local file changed or linked: ${item.path}`);
    return path;
  };
  if (args.includes("--check") || args.includes("--write")) pending.forEach(checkTarget);
  const raw = new Map<string, Buffer>();
  if (args.includes("--write") || args.includes("--check"))
    for (const item of pending) {
      if (!item.after || item.content !== undefined || raw.has(item.after)) continue;
      const text = blobs.get(item.after);
      const cached = text === undefined ? undefined : Buffer.from(text);
      // Only reuse decoded source if the UTF-8 round trip preserved the exact Git bytes.
      raw.set(item.after, cached && blobId(cached) === item.after ? cached : readBlob(item.after));
    }
  for (const item of pending) {
    process.stdout.write(
      `approved ${item.after === null ? "remove" : item.before ? "update" : "addition"}: ${item.path}\n`,
    );
    if (!args.includes("--write")) continue;
    const path = checkTarget(item);
    if (item.after === null) {
      unlinkSync(path);
      continue;
    }
    const content = item.content ?? raw.get(item.after)!;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content, { flag: item.before === null ? "wx" : "w" });
  }
  process.stdout.write(`overlays: ${packages.size} packages ${JSON.stringify(counts)}\n`);
  return blocked.length;
}
