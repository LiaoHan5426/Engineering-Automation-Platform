import { execFileSync } from "node:child_process";
import { globSync, lstatSync, readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";
import { join } from "node:path";
import { parse, parseDocument, isScalar } from "yaml";
import { FRONTEND_ROOT, HARNESS_DIR, WORKSPACE_YAML } from "./paths.ts";
import { readMigration } from "./policy.ts";
import { readWorkspaceFile, uniqueDependencies } from "./version-plan.ts";
import { readBlobs } from "./git-blobs.ts";
import { adaptSource, type SourceRules } from "./source-adaptation.ts";

interface Package {
  dsh?: { client?: { inject?: string[] } };
  name: string;
  version: string;
  private?: boolean;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

/** Batch fixed Git blobs, independent of the checked-out submodule and installed packages. */
export function inventory(
  commit: string,
  treeName: "packages" | "vendor" = "packages",
): (Package & { directory: string })[] {
  if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error("Expected fixed commit");
  const options = { cwd: HARNESS_DIR, maxBuffer: 32 * 1024 * 1024 };
  const tree = execFileSync("git", ["ls-tree", "-r", commit, "--", treeName], options).toString();
  const rows = [
    ...tree.matchAll(
      treeName === "vendor"
        ? /^100(?:644|755) blob ([a-f0-9]{40})\tvendor\/([\w/-]+)\/package\.json$/gm
        : /^100(?:644|755) blob ([a-f0-9]{40})\tpackages\/([^/\n]+\/[^/\n]+)\/package\.json$/gm,
    ),
  ];
  const ids = rows.map((row) => row[1]!);
  if (!ids.length && treeName === "vendor") return [];
  if (!ids.length) throw new Error("No grouped upstream manifests");
  const blobs = readBlobs(ids);
  return ids.map((id, index) => {
    return {
      ...(JSON.parse(blobs.get(id)!) as Package),
      directory: rows[index]![2]!,
    };
  });
}

export function catalogDelta(
  raw: string,
  old: Package[],
  next: Package[],
  reviewedServices: readonly string[] = [],
) {
  const pins = parse(raw).catalogs.dsh as Record<string, string>;
  const names = (list: Package[]) => new Set(list.filter((p) => !p.private).map((p) => p.name));
  const before = names(old),
    after = names(next);
  const retired = [...before].filter((n) => !after.has(n)).toSorted();
  const review: string[] = [],
    add: string[] = [],
    lines: string[] = [];
  for (const p of next) {
    if (
      p.private ||
      before.has(p.name) ||
      Object.hasOwn(pins, p.name) ||
      !/^@deepseek-ai\/dsh-[\w-]+$/.test(p.name)
    )
      continue;
    const deps = {
      ...p.dependencies,
      ...(reviewedServices.includes(p.name)
        ? Object.fromEntries(
            Object.entries(p.devDependencies ?? {}).filter(([key]) => key !== "react"),
          )
        : p.devDependencies),
      ...p.peerDependencies,
      ...p.optionalDependencies,
    };
    if (
      Object.keys(deps).some((n) =>
        /^(react|react-dom|@deepseek-ai\/dsh-client-ui-react)$/.test(n),
      ) ||
      !/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(p.version)
    ) {
      review.push(p.name);
      continue;
    }
    add.push(p.name);
    lines.push(`    "${p.name}": ${p.version}`);
  }
  const text = lines.length
    ? raw.replace(
        /^  dsh:[ \t]*\r?\n/m,
        (header) =>
          header +
          lines.toSorted().join(header.endsWith("\r\n") ? "\r\n" : "\n") +
          (header.endsWith("\r\n") ? "\r\n" : "\n"),
      )
    : raw;
  const result = parse(text).catalogs.dsh;
  if (add.some((name) => !Object.hasOwn(result, name)))
    throw new Error("Unsupported catalog layout");
  // Extractions may move into an existing supplier without a Git rename.
  // Compare the consumer's runtime edges, not the supplier's creation date.
  const runtime = (pkg: Package) =>
    Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies, ...pkg.optionalDependencies });
  const prior = new Map(old.map((pkg) => [pkg.name, new Set(runtime(pkg))]));
  const runtimeConsumers = next
    .flatMap((pkg) => {
      const previous = prior.get(pkg.name);
      if (!previous || pkg.private) return [];
      return runtime(pkg)
        .filter((name) => after.has(name) && !previous.has(name))
        .map((name) => `${pkg.name} -> ${name}`);
    })
    .toSorted();
  // DSH also declares browser imports in devDependencies, alongside test tooling.
  const previousDevelopment = new Map(
    old.map((pkg) => [pkg.name, new Set(Object.keys(pkg.devDependencies ?? {}))]),
  );
  const development = next
    .flatMap((pkg) => {
      if (pkg.private || !prior.has(pkg.name)) return [];
      const direct = new Set(runtime(pkg));
      return Object.keys(pkg.devDependencies ?? {})
        .filter(
          (name) =>
            after.has(name) &&
            !direct.has(name) &&
            !prior.get(pkg.name)?.has(name) &&
            !previousDevelopment.get(pkg.name)?.has(name),
        )
        .map((name) => `${pkg.name} -> ${name}`);
    })
    .toSorted();
  return { text, add, retired, review, consumers: runtimeConsumers, development };
}

function importedSpecifiers(source: string, names: readonly string[]) {
  const found = new Map<string, Set<string>>();
  for (const { fileName } of ts.preProcessFile(source, true, true).importedFiles) {
    for (const name of names) {
      if (fileName !== name && !fileName.startsWith(name + "/")) continue;
      const specs = found.get(name) ?? new Set<string>();
      specs.add(fileName);
      found.set(name, specs);
    }
  }
  return found;
}

export function removedImports(source: string, retired: readonly string[]) {
  if (!retired.some((n) => source.includes(n))) return [];
  const imports = importedSpecifiers(source, retired);
  return retired.filter((name) => imports.has(name));
}

type ExportSurface = { name: string; exports?: unknown };
function allowsPath(exports: unknown, path: string) {
  if (exports === undefined) return true;
  if (!exports || typeof exports !== "object" || Array.isArray(exports)) return false;
  const table = exports as Record<string, unknown>;
  if (Object.hasOwn(table, path)) return table[path] !== null;
  const match = Object.keys(table)
    .filter((key) => {
      const star = key.indexOf("*");
      return (
        star >= 0 &&
        path.length >= key.length &&
        path.startsWith(key.slice(0, star)) &&
        path.endsWith(key.slice(star + 1))
      );
    })
    .toSorted((a, b) => b.indexOf("*") - a.indexOf("*") || b.length - a.length)[0];
  return match !== undefined && table[match] !== null;
}

/** Check actual imports, not textual prefixes. Whole-package retirement is handled separately. */
export function removedSubpaths(old: ExportSurface[], next: ExportSurface[]) {
  const prior = new Map(old.map((p) => [p.name, p.exports]));
  const changed = new Map(
    next
      .filter(
        (p) =>
          prior.has(p.name) &&
          p.exports !== undefined &&
          JSON.stringify(prior.get(p.name)) !== JSON.stringify(p.exports),
      )
      .map((p) => [p.name, p.exports]),
  );
  const names = [...changed.keys()];
  return (source: string) => {
    if (!names.some((name) => source.includes(name + "/"))) return [];
    const hits = new Set<string>();
    for (const { fileName } of ts.preProcessFile(source, true, true).importedFiles) {
      const name = fileName.split("/", fileName.startsWith("@") ? 2 : 1).join("/");
      if (name === fileName || !changed.has(name)) continue;
      const path = "." + fileName.slice(name.length);
      if (allowsPath(prior.get(name), path) && !allowsPath(changed.get(name), path))
        hits.add(fileName);
    }
    return [...hits].toSorted();
  };
}

type Surface = { name: string; directory: string };

/** Check active configuration and fixture references that are not module imports. */
export function retiredSurfaceHits(root: string, targets: readonly Surface[], excluding?: string) {
  if (!targets.length) return [];
  const hits = new Set<string>();
  const patterns = [
    "package.json",
    "tsconfig*.json",
    "internal/tsconfig/*.json",
    "apps/*/package.json",
    "dsh-packages/*/*/package.json",
    "dsh-packages/*/*/*.{yaml,yml}",
    "{apps/*,dsh-packages/*/*}/{src,tests}/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
  ];
  const aliases = targets.map(({ name }) => `${name}-vue`);
  for (const raw of globSync(patterns, { cwd: root })) {
    const file = raw.replaceAll("\\", "/");
    if (excluding && file.startsWith(`dsh-packages/${excluding}/`)) continue;
    const text = readFileSync(join(root, file), "utf8");
    const config = /\.(json|ya?ml)$/.test(file);
    if (!config) {
      const names =
        excluding || file.startsWith("apps/")
          ? [...aliases, ...targets.map((item) => item.name)]
          : aliases;
      for (const name of removedImports(text, names)) hits.add(`${file}: ${name}`);
    }
    if (!config && !file.startsWith("apps/") && !file.endsWith("/slot-catalog.ts")) continue;
    for (const { name, directory } of targets) {
      const slug = name.replace(/^@deepseek-ai\/dsh-/, "");
      const leaf = directory.split("/")[1];
      const alias = `${name}-vue`;
      if (
        config &&
        text.includes(name) &&
        text
          .split(name)
          .slice(1)
          .some((rest) => /^(?:-vue)?(?:[^\w-]|$)/.test(rest))
      ) {
        hits.add(`${file}: ${text.includes(alias) ? alias : name}`);
      } else if (
        text.includes(`dsh-packages/${directory}/`) ||
        (file.endsWith("/slot-catalog.ts") && text.includes(`'${slug} `)) ||
        (file.startsWith("apps/") &&
          directory.startsWith("client/") &&
          (text.includes(`"${leaf}/src/`) || text.includes(`'${leaf}/src/`)))
      ) {
        hits.add(`${file}: ${directory}`);
      }
    }
  }
  return [...hits].toSorted();
}

function consumers(retired: string[], old: Surface[], next: Surface[], from: string, to: string) {
  const { sourceBatches = [] } = readMigration<{
    sourceBatches?: {
      from: string;
      to: string;
      paths: string[];
      preserve?: Record<string, SourceRules>;
    }[];
  }>();
  const approved = new Map(
    sourceBatches
      .filter((b) => b.from === from && b.to === to)
      .flatMap((b) => b.paths.map((path) => [path, b.preserve?.[path]] as const)),
  );
  const cwd = join(FRONTEND_ROOT, "dsh-packages");
  const manifests = globSync("*/*/package.json", { cwd }).map((file) => ({
    file,
    pkg: JSON.parse(readFileSync(join(cwd, file), "utf8")) as Package,
  }));
  const missing = retired.filter((n) => !manifests.some(({ pkg }) => pkg.name === n));
  const hits = retiredSurfaceHits(
    FRONTEND_ROOT,
    old.filter(
      (item) =>
        missing.includes(item.name) && !next.some((pkg) => pkg.directory === item.directory),
    ),
  );
  for (const { file, pkg } of manifests) {
    const declared = {
      ...pkg.dependencies,
      ...pkg.devDependencies,
      ...pkg.peerDependencies,
      ...pkg.optionalDependencies,
    };
    for (const name of missing)
      if (Object.hasOwn(declared, name))
        hits.push(`dsh-packages/${file.replaceAll("\\", "/")}: ${name}`);
  }
  const detect = removedSubpaths(
    old,
    next.filter((p) => !manifests.some(({ pkg }) => pkg.name === p.name)),
  );
  for (const raw of globSync(
    "{dsh-packages/*/*,apps/*}/{src,tests}/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}",
    { cwd: FRONTEND_ROOT },
  )) {
    const file = raw.replaceAll("\\", "/");
    const source = readFileSync(join(FRONTEND_ROOT, file), "utf8");
    for (const name of removedImports(source, missing)) hits.push(`${file}: ${name}`);
    let invalid = detect(source);
    // Only project exact reviewed replacements. Overlay preflight still
    // validates the target imports and refuses divergent or linked files.
    const relative = file.slice("dsh-packages/".length);
    if (
      invalid.length &&
      file.startsWith("dsh-packages/") &&
      approved.has(relative) &&
      /^[\w-]+\/[\w-]+\/src\/[\w./-]+\.[cm]?ts$/.test(relative)
    ) {
      const dir = relative.split("/", 2).join("/");
      const before = old.find((item) => item.directory === dir);
      if (before && next.some((item) => item.directory === dir && item.name === before.name)) {
        const pinned = (sha: string) =>
          execFileSync("git", ["show", `${sha}:packages/${relative}`], {
            cwd: HARNESS_DIR,
            encoding: "utf8",
          });
        const project = (sha: string) =>
          adaptSource(
            relative,
            pinned(sha),
            approved.get(relative),
            sha === from ? "before" : "after",
          );
        if (source === project(from)) invalid = detect(project(to));
      }
    }
    for (const specifier of invalid) hits.push(`${file}: removed export ${specifier}`);
  }
  return [...new Set(hits)].toSorted();
}

export function assertNoRetiredConsumers(from: string, to: string, projected?: { text?: string }) {
  if (from === to) return;
  const old = inventory(from),
    next = inventory(to);
  const plan = reviewedCatalog(from, to, old, next);
  if (projected) projected.text = plan.text;
  const hits = consumers(plan.retired, old, next, from, to);
  if (hits.length)
    throw new Error(`Resolve retired consumers before checkout:\n${hits.join("\n")}`);
  return planSplits(from, to, next, plan).pendingImports;
}

export function overlayGaps(edges: string[], local: ReadonlyMap<string, Package>) {
  return edges.flatMap((edge) => {
    const [source, target] = edge.split(" -> ");
    if (!source || !target) return [];
    const pkg = local.get(source);
    if (!pkg) return [];
    const deps = {
      ...pkg.dependencies,
      ...pkg.devDependencies,
      ...pkg.peerDependencies,
      ...pkg.optionalDependencies,
    };
    const supplier = local.get(target)?.name ?? target;
    return Object.hasOwn(deps, target) || Object.hasOwn(deps, supplier)
      ? []
      : [`${pkg.name} -> ${supplier}`];
  });
}

const sections = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
] as const;
interface SplitBatch {
  testDependencies?: Record<string, string[]>;
  from: string;
  to: string;
  edges: string[];
  reviewedServices?: string[];
  followClientInject?: boolean;
}

function workspaceLinks(pkg: Package) {
  return new Set(
    sections.flatMap((section) =>
      Object.entries(pkg[section] ?? {})
        .filter(([, spec]) => spec.startsWith("workspace:"))
        .map(([name]) => name),
    ),
  );
}

/** Check only links introduced by this plan. Cordis injection is not an install edge. */
function checkSplitCycles(local: ReadonlyMap<string, Package>, changes: Map<string, Package>) {
  const graph = new Map<string, Set<string>>();
  for (const [key, pkg] of local) graph.set(pkg.name, workspaceLinks(changes.get(key) ?? pkg));
  for (const [key, pkg] of changes) {
    const previous = workspaceLinks(local.get(key)!);
    for (const supplier of graph.get(pkg.name)!) {
      if (previous.has(supplier)) continue;
      const seen = new Set<string>();
      const queue = [[pkg.name, supplier]];
      for (const path of queue) {
        const current = path.at(-1)!;
        if (current === pkg.name) throw new Error(`Split dependency cycle: ${path.join(" -> ")}`);
        if (seen.has(current)) continue;
        seen.add(current);
        for (const next of graph.get(current) ?? []) queue.push([...path, next]);
      }
    }
  }
}

export function splitDependencies({
  edges,
  injectEdges = new Set<string>(),
  vendorTestEdges = new Set<string>(),
  available,
  upstream,
  local,
  pins,
}: {
  edges: string[];
  injectEdges?: ReadonlySet<string>;
  vendorTestEdges?: ReadonlySet<string>;
  available: string[];
  upstream: Package[];
  local: ReadonlyMap<string, Package>;
  pins: Record<string, string>;
}) {
  const changes = new Map<string, Package>();
  for (const edge of edges) {
    const [source, target] = edge.split(" -> ");
    if (
      !source ||
      !target ||
      !available.includes(edge) ||
      (!/^@deepseek-ai\/dsh-[\w-]+$/.test(target) && !vendorTestEdges.has(edge))
    )
      throw new Error(`Unknown split edge: ${edge}`);
    const official = upstream.find((pkg) => pkg.name === source);
    const original = local.get(source);
    if (!official || !original) throw new Error(`Missing split consumer: ${source}`);
    const supplier = local.get(target)?.name ?? target;
    if (!local.has(target) && !Object.hasOwn(pins, target))
      throw new Error(`Missing catalog or workspace supplier: ${target}`);
    const spec = local.has(target) ? "workspace:*" : "catalog:dsh";
    const pkg = changes.get(source) ?? structuredClone(original);
    for (const section of sections) {
      const required = Object.hasOwn(official[section] ?? {}, target);
      const existing = pkg[section]?.[supplier];
      if (
        (supplier !== target && pkg[section]?.[target] !== undefined) ||
        (existing !== undefined && (!required || existing !== spec))
      )
        throw new Error(`Split dependency conflict: ${edge} (${section})`);
      if (required && existing === undefined) {
        (pkg[section] ??= {})[supplier] = spec;
        changes.set(source, pkg);
      }
    }
    if (injectEdges.has(edge) && official.dsh?.client?.inject?.includes(target)) {
      const client = pkg.dsh?.client;
      if (!client) throw new Error(`Missing local browser face: ${source}`);
      const inject = (client.inject ??= []);
      if (
        !Array.isArray(inject) ||
        (target !== supplier && inject.includes(target)) ||
        inject.filter((name) => name === supplier).length > 1
      )
        throw new Error(`Split injection conflict: ${edge}`);
      if (!inject.includes(supplier)) {
        inject.push(supplier);
        changes.set(source, pkg);
      }
    }
  }
  checkSplitCycles(local, changes);
  return changes;
}

function reviewedCatalog(from: string, to: string, old: Package[], next: Package[]) {
  const { splitBatches = [], vendorBatches = [] } = readMigration<{
    vendorBatches?: { from: string; to: string; previousPins: Record<string, string> }[];
    splitBatches?: SplitBatch[];
  }>();
  const approved = vendorBatches.find(
    (batch) => batch.from === from && batch.to === to,
  )?.previousPins;
  const services = splitBatches
    .filter((batch) => batch.from === from && batch.to === to)
    .flatMap((batch) => {
      const names = batch.reviewedServices ?? [];
      for (const name of names)
        if (!batch.edges.some((edge) => edge.endsWith(` -> ${name}`)))
          throw new Error(`Unrelated service: ${name}`);
      return names;
    });
  const raw = readWorkspaceFile(FRONTEND_ROOT, "pnpm-workspace.yaml");
  const prior = new Map(inventory(from, "vendor").map((p) => [p.name, p.version]));
  const doc = parseDocument(raw);
  if (doc.errors.length) throw doc.errors[0];
  const edits: { start: number; end: number; value: string }[] = [];
  for (const { name, version, private: hidden } of inventory(to, "vendor")) {
    const previous = prior.get(name);
    if (
      hidden ||
      !previous ||
      previous === version ||
      !/^@deepseek-ai\/[\w-]+$/.test(name) ||
      !/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(version)
    )
      continue;
    const node = doc.getIn(["catalogs", "dsh", name], true);
    if (!isScalar(node) || !node.range || node.value === version) continue;
    if (
      typeof node.value !== "string" ||
      (node.value !== previous && node.value !== approved?.[name])
    ) {
      process.stdout.write(`review vendor pin: ${name}\n`);
      continue;
    }
    const [start, end] = node.range;
    const literal = raw.slice(start, end);
    if (!literal.includes(node.value)) throw new Error(`Encoded vendor pin: ${name}`);
    edits.push({ start, end, value: literal.replace(node.value, version) });
    process.stdout.write(`vendor catalog: ${name} ${node.value} -> ${version}\n`);
  }
  let text = raw;
  for (const { start, end, value } of edits.toSorted((a, b) => b.start - a.start))
    text = text.slice(0, start) + value + text.slice(end);
  return { ...catalogDelta(text, old, next, services), originalWorkspace: raw };
}

// preProcessFile omits computed module names; they may load any of these suppliers.
function computedImport(node: ts.Node): boolean {
  if (
    ts.isCallExpression(node) &&
    (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === "require"))
  ) {
    const spec = node.arguments[0];
    if (!spec || !ts.isStringLiteralLike(spec)) return true;
  }
  return ts.forEachChild(node, computedImport) ?? false;
}

/** Only infer erased imports. A value import of the same package still requires review. */
export function testTypePackages(source: string) {
  const file = ts.createSourceFile("test.ts", source, ts.ScriptTarget.Latest);
  const types = new Set<number>();
  for (const node of file.statements)
    if (ts.isImportDeclaration(node) && node.importClause?.isTypeOnly)
      types.add(node.moduleSpecifier.getStart(file));
  if (!types.size || computedImport(file)) return [];
  const names = new Set<string>();
  const runtime = new Set<string>();
  for (const { fileName, pos } of ts.preProcessFile(source, true, true).importedFiles) {
    const name = /^(@deepseek-ai\/dsh-[\w-]+)(?:\/|$)/.exec(fileName)?.[1];
    if (name) (types.has(pos) ? names : runtime).add(name);
  }
  return [...names].filter((name) => !runtime.has(name));
}

function planSplits(
  from: string,
  to: string,
  next: ReturnType<typeof inventory>,
  plan: ReturnType<typeof catalogDelta>,
) {
  const {
    overlayAliases,
    splitBatches = [],
    testBatches = [],
    sourceBatches = [],
  } = readMigration<{
    testBatches?: { from: string; to: string; packages: string[]; paths?: string[] }[];
    sourceBatches?: { from: string; to: string; paths: string[] }[];
    overlayAliases: Record<string, string>;
    splitBatches?: SplitBatch[];
  }>();
  const byDir = new Map(next.map((pkg) => [pkg.directory, pkg.name]));
  const root = join(FRONTEND_ROOT, "dsh-packages");
  const local = new Map<string, Package>();
  const paths = new Map<string, string>();
  for (const file of globSync("*/*/package.json", { cwd: root })) {
    const dir = file.replaceAll("\\", "/").split("/").slice(0, 2).join("/");
    const name = byDir.get(overlayAliases[dir] ?? dir);
    if (name) {
      if (local.has(name)) throw new Error(`Ambiguous overlay: ${name}`);
      paths.set(name, join(root, file));
      const raw = readFileSync(join(root, file), "utf8");
      local.set(name, JSON.parse(uniqueDependencies(file, raw)) as Package);
    }
  }
  const batches = splitBatches.filter((batch) => batch.from === from && batch.to === to);
  const edges = batches.flatMap((batch) => batch.edges);
  const testEdges = new Set<string>();
  const vendorTestEdges = new Set<string>();
  const pins = parse(plan.text).catalogs.dsh;
  let vendors: ReturnType<typeof inventory> | undefined;
  const pendingImports = new Map<string, Set<string>>();
  const upstream = structuredClone(next);
  const candidates = new Map<string, string>();
  for (const batch of testBatches) {
    if (batch.from !== from || batch.to !== to) continue;
    for (const dir of batch.packages) {
      const target = overlayAliases[dir] ?? dir;
      if (!local.has(byDir.get(target) ?? "")) continue;
      for (const path of batch.paths ?? [])
        if (/^tests\/(?:[\w-]+\/)*[\w.-]+\.spec\.ts$/.test(path))
          candidates.set(`packages/${target}/${path}`, `${dir}/${path}`);
    }
  }
  const inferred: Record<string, string[]> = {};
  const testSources = new Map<string, string>();
  if (candidates.size) {
    // Keep the command line bounded on Windows even for large test batches.
    const tree = execFileSync("git", ["ls-tree", "-r", to, "--", "packages"], {
      cwd: HARNESS_DIR,
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    });
    const rows = [...tree.matchAll(/^100644 blob ([a-f0-9]{40})\t(.+)$/gm)].filter((row) =>
      candidates.has(row[2]!),
    );
    const blobs = readBlobs(rows.map((row) => row[1]!));
    for (const [, id, path] of rows) {
      const file = candidates.get(path!);
      if (!file) continue;
      const source = blobs.get(id!)!;
      testSources.set(path!, source);
      if (batches.some((batch) => batch.testDependencies?.[file])) continue;
      const consumer = next.find((p) => path!.startsWith(`packages/${p.directory}/`))!;
      const original = local.get(consumer.name)!;
      const names = testTypePackages(source).filter(
        (name) =>
          !local.has(name) &&
          Object.hasOwn(pins, name) &&
          next.some((p) => p.name === name && !p.private) &&
          sections.every(
            (section) =>
              !original[section]?.[name] &&
              (section === "devDependencies" || !consumer[section]?.[name]),
          ),
      );
      if (names.length) inferred[file] = names;
    }
  }
  batches.push({ from, to, edges: [], testDependencies: inferred });
  for (const batch of batches) {
    for (const [file, names] of Object.entries(batch.testDependencies ?? {})) {
      if (!/^[\w-]+\/[\w-]+\/tests\/(?:[\w-]+\/)*[\w.-]+\.[cm]?[jt]sx?$/.test(file))
        throw new Error(`Invalid test path: ${file}`);
      const dir = file.split("/", 2).join("/");
      const consumer = upstream.find((p) => p.directory === (overlayAliases[dir] ?? dir));
      if (!consumer) throw new Error(`Unknown test consumer: ${file}`);
      // The policy and install checks use workspace paths. Overlay matching uses the Git tree.
      const upstreamFile = consumer.directory + file.slice(dir.length);
      const source =
        testSources.get(`packages/${upstreamFile}`) ??
        execFileSync("git", ["show", `${to}:packages/${upstreamFile}`], {
          cwd: HARNESS_DIR,
          encoding: "utf8",
        });
      const imports = importedSpecifiers(source, names);
      for (const name of names) {
        const specs = imports.get(name);
        if (
          specs &&
          /^@deepseek-ai\/cordis-plugin-[\w-]+$/.test(name) &&
          !local.has(name) &&
          (vendors ??= inventory(to, "vendor")).some(
            (p) => p.name === name && !p.private && p.version === pins[name],
          )
        ) {
          vendorTestEdges.add(`${consumer.name} -> ${name}`);
        } else if (!specs || !next.some((p) => p.name === name && !p.private))
          throw new Error(`Unverified test dependency: ${file} -> ${name}`);
        // Keep official runtime roles. Only undeclared test imports default to development.
        if (!sections.some((section) => Object.hasOwn(consumer[section] ?? {}, name)))
          (consumer.devDependencies ??= {})[name] = "workspace:*";
        testEdges.add(`${consumer.name} -> ${name}`);
        const original = local.get(consumer.name);
        if (
          original &&
          !local.has(name) &&
          !sections.some((section) => Object.hasOwn(original[section] ?? {}, name))
        ) {
          const pending = pendingImports.get(upstreamFile) ?? new Set<string>();
          for (const spec of specs) pending.add(spec);
          pendingImports.set(upstreamFile, pending);
        }
      }
    }
  }
  const changes = splitDependencies({
    edges: [...new Set([...edges, ...testEdges])],
    injectEdges: new Set(
      batches.filter((batch) => batch.followClientInject === true).flatMap((batch) => batch.edges),
    ),
    available: [...plan.consumers, ...plan.development, ...testEdges],
    upstream,
    local,
    pins,
    vendorTestEdges,
  });
  // Only exact approved source files importing a newly planned split may wait for install.
  for (const batch of sourceBatches) {
    if (batch.from !== from || batch.to !== to) continue;
    for (const file of batch.paths) {
      if (!/^[\w-]+\/[\w-]+\/src\/(?:[\w-]+\/)*[\w.-]+\.[cm]?ts$/.test(file)) continue;
      const dir = file.split("/", 2).join("/");
      const upstreamDir = overlayAliases[dir] ?? dir;
      const name = byDir.get(upstreamDir);
      if (!name) continue;
      const original = local.get(name),
        updated = changes.get(name);
      if (!original || !updated) continue;
      const added = edges
        .filter((edge) => edge.startsWith(`${name} -> `))
        .map((edge) => edge.slice(name.length + 4))
        .filter(
          (dep) =>
            !local.has(dep) &&
            !sections.some((s) => Object.hasOwn(original[s] ?? {}, dep)) &&
            sections.some((s) => Object.hasOwn(updated[s] ?? {}, dep)),
        );
      if (!added.length) continue;
      const path = upstreamDir + file.slice(dir.length);
      const source = execFileSync("git", ["show", `${to}:packages/${path}`], {
        cwd: HARNESS_DIR,
        encoding: "utf8",
      });
      const used = importedSpecifiers(source, added);
      if (used.size)
        pendingImports.set(path, new Set([...used.values()].flatMap((specs) => [...specs])));
    }
  }
  for (const [name, pkg] of changes) {
    const path = paths.get(name)!;
    const stat = lstatSync(path);
    if (
      !stat.isFile() ||
      stat.nlink !== 1 ||
      !lstatSync(root).isDirectory() ||
      !lstatSync(join(path, "..")).isDirectory() ||
      !lstatSync(join(path, "../..")).isDirectory()
    )
      throw new Error(`Unsafe split manifest: ${path}`);
    local.set(name, pkg);
  }
  return { local, paths, changes, pendingImports };
}

export function syncCatalog(
  from: string,
  to: string,
  write = false,
  pending?: Map<string, Set<string>>,
  projected?: { text?: string },
) {
  if (from === to) return 0;
  const next = inventory(to);
  const old = inventory(from);
  const plan = reviewedCatalog(from, to, old, next);
  if (projected) projected.text = plan.text;
  const { local, paths, changes, pendingImports } = planSplits(from, to, next, plan);
  for (const [path, names] of pendingImports) pending?.set(path, names);
  for (const gap of overlayGaps([...plan.consumers, ...plan.development], local))
    process.stdout.write(`review overlay dependency: ${gap}\n`);
  for (const kind of ["add", "retired", "review"] as const)
    for (const name of plan[kind]) process.stdout.write(`catalog ${kind}: ${name}\n`);
  for (const edge of plan.consumers) process.stdout.write(`new runtime dependency: ${edge}\n`);
  for (const edge of plan.development)
    process.stdout.write(`new browser/dev dependency: ${edge}\n`);
  const hits = consumers(plan.retired, old, next, from, to);
  for (const hit of hits) process.stdout.write(`retired consumer: ${hit}\n`);
  if (write && hits.length)
    throw new Error(
      `Resolve ${hits.length} retired package references before importing the baseline`,
    );
  if (write && readWorkspaceFile(FRONTEND_ROOT, "pnpm-workspace.yaml") !== plan.originalWorkspace)
    throw new Error("Workspace catalog changed during migration");
  if (write && plan.text !== plan.originalWorkspace) writeFileSync(WORKSPACE_YAML, plan.text);
  for (const [name, pkg] of changes) {
    process.stdout.write(`approved split dependencies: ${pkg.name}\n`);
    if (write) writeFileSync(paths.get(name)!, JSON.stringify(pkg, null, 2) + "\n");
  }
  return hits.length;
}
