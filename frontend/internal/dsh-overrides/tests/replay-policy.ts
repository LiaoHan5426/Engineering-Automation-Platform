import { readFileSync } from "node:fs";

/** Project production rules onto the only package extracted into a replay fixture. */
export function replayPolicy(file: string, dir: string) {
  const policy = JSON.parse(readFileSync(file, "utf8"));
  const name = dir.slice("dsh-packages/".length);
  const inside = (path: string) => path.startsWith(`${name}/`);
  for (const batch of policy.sourceBatches) {
    batch.paths = batch.paths.filter(inside);
    batch.preserve = Object.fromEntries(
      Object.entries(batch.preserve ?? {}).filter(([path]) => inside(path)),
    );
  }
  policy.sourceBatches = policy.sourceBatches.filter(
    (batch: { paths: string[] }) => batch.paths.length,
  );
  policy.testBatches = policy.testBatches
    .filter((batch: { packages: string[] }) => batch.packages.includes(name))
    .map((batch: object) => ({ ...batch, packages: [name] }));
  policy.upgradeDispositions = policy.upgradeDispositions.filter((item: { path: string }) =>
    inside(item.path),
  );
  return JSON.stringify(policy);
}
