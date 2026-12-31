import { execFileSync } from "node:child_process";
import { lstatSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { readJSON } from "@eap/node-utils";
import { FRONTEND_ROOT, HARNESS_DIR, UPSTREAM_LOCK } from "./paths.ts";
import { mapTestImports } from "./overlay.ts";

/** Format only pinned Git input, never normalize away changes in local text. */
function formattedMirror(name: string, text: string) {
  let result: string;
  try {
    result = execFileSync("vp", ["fmt", `--stdin-filepath=${name}`], {
      cwd: FRONTEND_ROOT,
      input: text,
      encoding: "utf8",
    });
  } catch (cause) {
    throw new Error(
      `vp fmt failed for ${name}; check frontend dependencies and Vite+ configuration.`,
      { cause },
    );
  }
  if (text.trim() && !result.trim()) throw new Error(`Empty formatter result: ${name}`);
  return result.replaceAll("\r\n", "\n");
}

const formattable = /\.(?:md|[cm]?[jt]sx?)$/;

export function scriptAction(
  local: string | undefined,
  previous: string | undefined,
  target: string | undefined,
  name = "",
) {
  if (local === undefined) return target === undefined ? "keep" : "create";
  const normalized = local.replaceAll("\r\n", "\n");
  if (normalized === target) return "keep";
  if (normalized !== previous && formattable.test(name) && target !== undefined) {
    if (normalized === formattedMirror(name, target)) return "keep";
    if (
      previous !== undefined &&
      previous !== target &&
      normalized === formattedMirror(name, previous)
    )
      return "update";
  }
  if (normalized !== previous) return "conflict";
  return target === undefined ? "remove" : "update";
}

export function planMirror(
  local: string | undefined,
  previous: string | undefined,
  target: string | undefined,
  name: string,
) {
  const action = scriptAction(local, previous, target, name);
  const format = (action === "create" || action === "update") && formattable.test(name);
  return {
    action,
    target: format && target !== undefined ? formattedMirror(name, target) : target,
  };
}

interface MirrorLock {
  importedCommit: string;
  mirroredScripts: string[];
  mirroredPackages: string[];
  mirroredTestImports?: Record<string, string>;
}

function inventory(lock: MirrorLock, sha: string) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("Expected fixed SHA");
  const paths = lock.mirroredScripts.map((name) => {
    if (!/^[\w-]+\.(?:ts|mjs)$/.test(name)) throw new Error(`Invalid helper: ${name}`);
    return `scripts/${name}`;
  });
  for (const pkg of lock.mirroredPackages) {
    if (!/^(?:apps|packages\/[\w-]+)\/[\w-]+$/.test(pkg))
      throw new Error(`Invalid package: ${pkg}`);
    paths.push(pkg);
  }
  const files = new Map<string, string>();
  if (!paths.length) return files;
  const tree = execFileSync("git", ["ls-tree", "-rz", sha, "--", ...paths], {
    cwd: HARNESS_DIR,
    encoding: "utf8",
  });
  for (const entry of tree.split("\0").filter(Boolean)) {
    const match = /^100644 blob ([a-f0-9]{40})\t([\w./-]+)$/.exec(entry);
    if (
      !match ||
      !match[1] ||
      !match[2] ||
      match[2].split("/").some((part) => part.startsWith(".") || part === "node_modules")
    )
      throw new Error(`Review upstream entry: ${entry}`);
    files.set(match[2], match[1]);
  }
  return files;
}

function blob(id: string | undefined) {
  if (!id) return undefined;
  const data = execFileSync("git", ["cat-file", "blob", id], { cwd: HARNESS_DIR });
  if (data.includes(0)) throw new Error(`Review binary blob: ${id}`);
  return new TextDecoder("utf8", { fatal: true, ignoreBOM: true }).decode(data);
}

export function syncScripts(lock: MirrorLock, commit: string, write: boolean) {
  const next = inventory(lock, commit);
  const old = commit === lock.importedCommit ? next : inventory(lock, lock.importedCommit);
  for (const required of [
    ...lock.mirroredScripts.map((n) => `scripts/${n}`),
    ...lock.mirroredPackages.map((p) => `${p}/package.json`),
  ]) {
    if (!next.has(required)) throw new Error(`Review removed upstream input: ${required}`);
  }
  const plan = [...new Set([...next.keys(), ...old.keys()])].map((name) => {
    const relative = name.replace(/^packages\//, "dsh-packages/");
    let path = FRONTEND_ROOT;
    for (const part of relative.split("/").slice(0, -1)) {
      path = join(path, part);
      const parent = lstatSync(path, { throwIfNoEntry: false });
      if (parent && !parent.isDirectory()) throw new Error(`Unsafe parent: ${path}`);
    }
    path = join(FRONTEND_ROOT, relative);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (stat && !stat.isFile()) throw new Error(`Not a regular file: ${path}`);
    const project = (id: string | undefined) => {
      const source = blob(id);
      return source && lock.mirroredTestImports && /\/tests\/.*\.[cm]?[jt]sx?$/.test(name)
        ? mapTestImports(source, lock.mirroredTestImports)
        : source;
    };
    const target = project(next.get(name));
    const previous = old.get(name) === next.get(name) ? target : project(old.get(name));
    const local = stat ? readFileSync(path, "utf8") : undefined;
    if (commit !== lock.importedCommit && old.get(name) === next.get(name) && local !== undefined) {
      return { path, action: "keep" as const, target: undefined };
    }
    const change = planMirror(local, previous, target, relative);
    if (change.action === "conflict") throw new Error(`Local edits: ${path}`);
    return { path, ...change };
  });
  for (const { action, path, target } of plan) {
    if (action === "keep") continue;
    process.stdout.write(`${action} ${path}\n`);
    if (!write) continue;
    if (action === "remove") unlinkSync(path);
    else if (target !== undefined) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, target, { flag: action === "create" ? "wx" : "w" });
    }
  }
}

export function runSyncScripts(args: string[]) {
  const lock = readJSON<MirrorLock>(UPSTREAM_LOCK);
  syncScripts(lock, lock.importedCommit, args.includes("--write"));
}
