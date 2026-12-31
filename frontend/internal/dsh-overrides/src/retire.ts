import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { lstatSync, mkdtempSync, readFileSync, readdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { inventory, retiredSurfaceHits } from "./catalog-delta.ts";
import { FRONTEND_ROOT, HARNESS_DIR, UPSTREAM_LOCK } from "./paths.ts";
import { readMigration, reviewBase } from "./policy.ts";
import { readJSON } from "@eap/node-utils";

type Row = { name: string; directory: string };
interface Plan {
  root: string;
  directory: string;
  upstream?: string;
  from: string;
  to: string;
  before: Row[];
  after: Row[];
}

/** The confirmation covers both Git identities and all local entries, including ignored files. */
export function retirePackage(
  { root, directory, upstream = directory, from, to, before, after }: Plan,
  confirmation?: string,
) {
  if (!/^[\w-]+\/[\w-]+$/.test(directory)) throw new Error("Invalid overlay directory");
  const source = before.find((item) => item.directory === upstream);
  if (
    !source?.name ||
    after.some((item) => item.name === source.name || item.directory === upstream) ||
    before.filter((item) => item.name === source.name).length !== 1
  )
    throw new Error(`Package not retired: ${upstream}`);
  const base = join(root, "dsh-packages");
  const dir = join(base, directory);
  for (const path of [base, join(base, directory.split("/")[0]!), dir])
    if (!lstatSync(path).isDirectory()) throw new Error(`Unsafe directory: ${path}`);
  const digest = createHash("sha256").update(
    JSON.stringify([from, to, directory, upstream, source.name]),
  );
  function walk(relative: string) {
    for (const file of readdirSync(join(dir, relative)).toSorted()) {
      const key = join(relative, file);
      const path = join(dir, key);
      const info = lstatSync(path);
      if (info.isDirectory()) {
        digest.update(JSON.stringify([key, "dir"]));
        walk(key);
      } else if (info.isFile() && info.nlink === 1)
        digest.update(JSON.stringify([key, info.size])).update(readFileSync(path));
      else throw new Error(`Review linked or special file: ${key}`);
    }
  }
  walk("");
  const pkg = readJSON<{ name: string }>(join(dir, "package.json"));
  if (pkg.name !== source.name && pkg.name !== `${source.name}-vue`)
    throw new Error(`Unexpected local identity: ${pkg.name}`);
  const hits = retiredSurfaceHits(root, [source], directory);
  if (hits.length) throw new Error(`Resolve external consumers first:\n${hits.join("\n")}`);
  const token = digest.digest("hex");
  if (confirmation === undefined) return token;
  if (confirmation !== token) throw new Error("Package or revision changed; review again");
  const backup = join(mkdtempSync(join(root, "..", ".dsh-retired-")), directory.replace("/", "-"));
  renameSync(dir, backup);
  return backup;
}

export function runRetire(args: string[]) {
  const [directory, ref, flag, confirmation] = args;
  if (
    !directory ||
    !ref ||
    !(args.length === 2 || (args.length === 4 && flag === "--apply" && confirmation))
  )
    throw new Error("retire <group/package> <target> [--apply <digest>]");
  const lock = readJSON<{
    acceptedCommit?: string;
    importedCommit: string;
    migrationManifest: string;
  }>(UPSTREAM_LOCK);
  const from = reviewBase(lock);
  const to = execFileSync("git", ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`], {
    cwd: HARNESS_DIR,
    encoding: "utf8",
  }).trim();
  const { overlayAliases } = readMigration<{ overlayAliases: Record<string, string> }>(lock);
  const result = retirePackage(
    {
      root: FRONTEND_ROOT,
      directory,
      upstream: overlayAliases[directory] ?? directory,
      from,
      to,
      before: inventory(from),
      after: inventory(to),
    },
    confirmation,
  );
  process.stdout.write(
    confirmation
      ? `Retained backup: ${result}\n`
      : `Review ${directory} ${from} -> ${to}; confirmation: ${result}\n`,
  );
}
