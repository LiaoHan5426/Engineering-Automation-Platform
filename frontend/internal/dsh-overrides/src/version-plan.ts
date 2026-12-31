import { globSync, lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isMap, isScalar, parseDocument } from "yaml";
import { migrationPath } from "./policy.ts";

const dsh = /^@deepseek-ai\/dsh(?:-[\w-]+)?$/;
const sections = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];

function workspacePolicy(root: string, workspace: string) {
  const doc = parseDocument(workspace);
  if (doc.errors.length) throw new Error(`pnpm-workspace.yaml: ${doc.errors[0]?.message}`);
  const pins = doc.getIn(["catalogs", "dsh"]);
  if (!isMap(pins)) throw new Error("Missing DSH catalog");
  const workspaces: unknown = doc.toJS().packages;
  if (
    !Array.isArray(workspaces) ||
    !workspaces.length ||
    workspaces.some(
      (x) =>
        typeof x !== "string" ||
        !/^!?[\w*.-]+(?:\/[\w*.-]+)*$/.test(x) ||
        x.replace(/^!/, "").split("/").includes(".."),
    )
  )
    throw new Error("Invalid pnpm workspace patterns");
  const patterns = workspaces.filter((x) => !x.startsWith("!")).map((x) => x + "/package.json");
  const exclude = workspaces
    .filter((x) => x.startsWith("!"))
    .map((x) => x.slice(1) + "/package.json");
  const files = [
    "package.json",
    ...globSync(patterns, { cwd: root, exclude: [...exclude, "**/node_modules/**"] }),
  ].map((name) => name.replaceAll("\\", "/"));
  return { files, catalog: pins.toJSON() as Record<string, string> };
}

/** Only an explicit release pair can authorize replacing a matching literal. */
function dependencyFields(
  file: string,
  pkg: Record<string, Record<string, string>>,
  catalog: Record<string, string>,
  releases: readonly string[] = [],
) {
  const fields: string[][] = [];
  const invalid: string[] = [];
  for (const section of sections) {
    for (const [dep, spec] of Object.entries(pkg[section] ?? {})) {
      if (!dsh.test(dep)) continue;
      const path = `${file}:${section}:${dep}`;
      if (spec === "catalog:dsh" && !catalog[dep])
        throw new Error(`Missing catalog:dsh entry: ${path}`);
      if (spec === "catalog:dsh" || spec === "workspace:*") continue;
      if (
        typeof spec === "string" &&
        /^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(spec) &&
        releases.includes(spec) &&
        releases.includes(catalog[dep] ?? "")
      )
        fields.push([section, dep]);
      else invalid.push(`${path} = ${spec} (catalog:dsh: ${catalog[dep] ?? "missing"})`);
    }
  }
  if (invalid.length)
    throw new Error(
      `Use catalog:dsh or workspace:* instead of hardcoded DSH versions:\n${invalid.join("\n")}`,
    );
  return fields;
}

/** Catalog checks, dry runs and writes must inspect the same unlinked workspace files. */
export function readWorkspaceFile(root: string, file: string) {
  let path = root;
  for (const part of file.split("/")) {
    if (!part || part === ".." || part === "." || /[\\:]/.test(part))
      throw new Error(`Unsafe workspace path: ${file}`);
    path = join(path, part);
    if (lstatSync(path).isSymbolicLink()) throw new Error(`Linked workspace path: ${file}`);
  }
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.nlink !== 1) throw new Error(`Linked manifest: ${file}`);
  return readFileSync(path, "utf8");
}

// app-boot reads raw manifests, not pnpm's resolved peers. Only project a
// single exact release for local overlays whose catalog peers agree.
function runtimePin(
  file: string,
  pkg: Record<string, Record<string, string>>,
  catalog: Record<string, string>,
  releases: readonly string[] = [],
) {
  if (!file.startsWith("dsh-packages/")) return;
  const pins = new Set(
    Object.entries(pkg.peerDependencies ?? {})
      .filter(([name, spec]) => dsh.test(name) && spec !== "workspace:*")
      .map(([name]) => catalog[name]),
  );
  if (!pins.size) return;
  const [pin] = pins;
  if (
    pins.size !== 1 ||
    !pin ||
    !/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(pin) ||
    (releases.length && !releases.includes(pin))
  )
    throw new Error(`Inconsistent DSH peer catalog: ${file}`);
  const engine = pkg.engines?.dsh;
  if (engine !== pin && !(releases.length && (engine === undefined || releases.includes(engine))))
    throw new Error(`Expected engines.dsh=${pin} for catalog peers: ${file}`);
  return pin;
}

/** Reject release literals even when the same dependency uses a catalog in another section. */
export function verifyCatalogPins(root: string) {
  const read = (file: string) => readWorkspaceFile(root, file);
  const { files, catalog } = workspacePolicy(root, read("pnpm-workspace.yaml"));
  for (const file of files) {
    const raw = read(file);
    const checked = uniqueDependencies(file, raw);
    if (checked !== raw) throw new Error(`Duplicate dependency: ${file}`);
    const pkg = JSON.parse(checked);
    dependencyFields(file, pkg, catalog);
    runtimePin(file, pkg, catalog);
  }
}

/** Remove earlier identical DSH entries within a single JSON dependency map only. */
export function uniqueDependencies(file: string, raw: string) {
  const strict = parseDocument(raw);
  if (!strict.errors.length) return raw;
  if (strict.errors.some((error) => error.code !== "DUPLICATE_KEY"))
    throw new Error(`${file}: ${strict.errors[0]?.message}`);
  const doc = parseDocument(raw, { uniqueKeys: false });
  const edits: [number, number][] = [];
  for (const section of sections) {
    const map = doc.get(section, true);
    if (!isMap(map)) continue;
    const seen = new Map<string, string>();
    for (const { key, value } of map.items.toReversed()) {
      if (
        !isScalar(key) ||
        typeof key.value !== "string" ||
        !dsh.test(key.value) ||
        !isScalar(value) ||
        typeof value.value !== "string"
      )
        continue;
      if (seen.has(key.value)) {
        if (seen.get(key.value) !== value.value)
          throw new Error(`Conflicting dependency: ${file}:${section}:${key.value}`);
        if (!key.range || !value.range) throw new Error(`Missing dependency range: ${file}`);
        const end = value.range[1];
        const separator = /^\s*,\s*/.exec(raw.slice(end));
        if (!separator) throw new Error(`Expected dependency separator: ${file}`);
        edits.push([key.range[0], end + separator[0].length]);
      }
      seen.set(key.value, value.value);
    }
  }
  for (const [start, end] of edits.toSorted((a, b) => b[0] - a[0]))
    raw = raw.slice(0, start) + raw.slice(end);
  const remaining = edits.length ? parseDocument(raw) : strict;
  if (remaining.errors.length) throw new Error(`${file}: ${remaining.errors[0]?.message}`);
  return raw;
}

/** Plan edits by scalar range so comments, unrelated pins and JSON formatting survive. */
export function versionPlan(
  root: string,
  from: string,
  to: string,
  lock: { migrationManifest: string },
  projectedWorkspace?: string,
) {
  if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(to)) throw new Error("Invalid target version");
  const manifest = migrationPath(root, lock);
  const result = new Map<string, string>();
  const read = (file: string) => readWorkspaceFile(root, file);
  const edit = (file: string, raw: string, paths: string[][]) => {
    const doc = parseDocument(raw);
    if (doc.errors.length) throw new Error(`${file}: ${doc.errors[0]?.message}`);
    let text = raw;
    const ranges = paths
      .map((path) => {
        const node = doc.getIn(path, true);
        if (!isScalar(node) || !node.range)
          throw new Error(`Expected scalar: ${file}:${path.join(".")}`);
        const dependency = path.length === 2 && sections.includes(path[0]!);
        return {
          range: node.range,
          original: dependency ? String(node.value) : from,
          replacement: dependency ? "catalog:dsh" : to,
        };
      })
      .toSorted((a, b) => b.range[0] - a.range[0]);
    for (const {
      range: [start, end],
      original,
      replacement,
    } of ranges) {
      const value = raw.slice(start, end),
        i = value.lastIndexOf(original);
      if (i < 0) throw new Error(`Encoded version in ${file}`);
      text = text.slice(0, start + i) + replacement + text.slice(start + i + original.length);
    }
    if (text !== raw) result.set(file, text);
  };
  const yaml = "pnpm-workspace.yaml",
    actual = read(yaml),
    workspace = projectedWorkspace ?? actual;
  const { files, catalog } = workspacePolicy(root, workspace);
  for (const file of files) {
    const original = read(file);
    const raw = uniqueDependencies(file, original);
    const pkg = JSON.parse(raw);
    if (raw !== original) result.set(file, raw);
    const fields = dependencyFields(file, pkg, catalog, [from, to]);
    const pin = runtimePin(file, pkg, catalog, [from, to]);
    if (pin && pkg.engines?.dsh === from) fields.push(["engines", "dsh"]);
    if (dsh.test(pkg.name) && pkg.version === from) fields.push(["version"]);
    if (fields.length || raw !== original) edit(file, raw, fields);
    if (pin && pkg.engines?.dsh === undefined) {
      const text = result.get(file) ?? raw;
      if (pkg.engines !== undefined)
        throw new Error(`Review existing engines before adding engines.dsh: ${file}`);
      const updated = text.replace(
        /^(\s*"version":\s*"[^"]+",)(\r?\n)([ \t]*)/m,
        `$1$2$3"engines": { "dsh": "${to}" },$2$3`,
      );
      if (JSON.parse(updated).engines?.dsh !== to)
        throw new Error(`Cannot insert engines.dsh: ${file}`);
      result.set(file, updated);
    }
  }
  edit(
    yaml,
    workspace,
    Object.keys(catalog)
      .filter((k) => dsh.test(k) && catalog[k] === from)
      .map((k) => ["catalogs", "dsh", k]),
  );
  const json = read(manifest);
  const paths: string[][] = [];
  for (const [key, feature] of Object.entries(
    JSON.parse(json).features as Record<string, { local?: string }>,
  )) {
    const ref = feature.local;
    if (!ref) continue;
    if (
      (ref.endsWith("@" + from) && dsh.test(ref.slice(0, -from.length - 1))) ||
      (ref.endsWith("-" + from + ".tgz") &&
        /^build-overrides\/tarballs\/deepseek-ai-dsh-[\w-]+$/.test(ref.slice(0, -from.length - 5)))
    )
      paths.push(["features", key, "local"]);
  }
  edit(manifest, json, paths);
  return result;
}
