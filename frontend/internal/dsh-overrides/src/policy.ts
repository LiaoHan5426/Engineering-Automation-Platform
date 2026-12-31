import { readJSON } from "@eap/node-utils";
import { join } from "node:path";
import { FRONTEND_ROOT, UPSTREAM_LOCK } from "./paths.ts";
import { lstatSync } from "node:fs";

export function migrationPath(root: string, lock: { migrationManifest: string }) {
  const file = lock.migrationManifest;
  if (
    typeof file !== "string" ||
    !file.endsWith(".json") ||
    !file.split("/").every((segment) => /^[\w-][\w.-]*$/.test(segment))
  )
    throw new Error("Unsafe migration manifest path");
  let path = root;
  for (const part of file.split("/")) {
    path = join(path, part);
    if (lstatSync(path).isSymbolicLink()) throw new Error(`Linked migration path: ${file}`);
  }
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.nlink !== 1) throw new Error(`Unsafe migration manifest: ${file}`);
  return file;
}

export function readMigration<T>(lock = readJSON<{ migrationManifest: string }>(UPSTREAM_LOCK)) {
  return readJSON<T>(join(FRONTEND_ROOT, migrationPath(FRONTEND_ROOT, lock)));
}

type Baseline = { importedCommit: string; acceptedCommit?: string };

/** Import advances materialized inputs, not the boundary of the outstanding review. */
export function reviewBase(lock: Baseline) {
  return lock.acceptedCommit ?? lock.importedCommit;
}

export function assertImportTarget(lock: Baseline, target: string) {
  if (reviewBase(lock) !== lock.importedCommit && target !== lock.importedCommit) {
    throw new Error(
      `Baseline ${lock.importedCommit} pending review. Validate and accept it before importing ${target}.`,
    );
  }
}

type Rule = { source: string; mode: "runtime" | "static" | "locale" | "hybrid" };

export function assertArchiveSet(entries: readonly string[], version: string) {
  const expected = new Set(tarballPolicy().map(({ slug }) => `${slug}-${version}.tgz`));
  const actual = new Set(entries.filter((file) => file.endsWith(".tgz")));
  const missing = [...expected].filter((file) => !actual.has(file));
  const unexpected = [...actual].filter((file) => !expected.has(file));
  if (missing.length || unexpected.length)
    throw new Error(
      `Tarball inventory mismatch: missing [${missing.join(", ")}]; unexpected [${unexpected.join(", ")}]`,
    );
}

export function tarballPolicy() {
  const { tarballPolicy: rules } = readMigration<{ tarballPolicy: Record<string, Rule> }>();
  if (!Object.keys(rules).length) throw new Error("Empty tarball policy");
  return Object.entries(rules).map(([name, { source, mode }]) => {
    if (
      !/^@deepseek-ai\/dsh-[\w-]+$/.test(name) ||
      !/^[\w-]+\/[\w-]+$/.test(source) ||
      !["runtime", "static", "locale", "hybrid"].includes(mode)
    )
      throw new Error(`Invalid tarball policy: ${name}`);
    return { name, mode, dir: `packages/${source}`, slug: name.slice(1).replace("/", "-") };
  });
}
