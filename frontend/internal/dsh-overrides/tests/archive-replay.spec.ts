import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as tar from "tar";
import { expect, test } from "vite-plus/test";
import { FRONTEND_ROOT, HARNESS_DIST_NPM, TARBALLS_DIR } from "../src/paths.ts";
import { tarballPolicy } from "../src/policy.ts";
import { publishArchive } from "../src/sync-tarballs.ts";
import { verifyHybridUpgrade } from "../src/verify-overrides.ts";

async function entry(file: string, name: string) {
  const chunks: Buffer[] = [];
  await tar.t({
    file,
    strict: true,
    onReadEntry(item) {
      if (item.path === `package/lib/${name}`)
        item.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
        });
    },
  });
  if (!chunks.length) throw new Error(`Missing ${name} in ${file}`);
  return Buffer.concat(chunks);
}

// Opt in: requires a local historical frontend commit and prepared upstream packages.
const revision = process.env.EAP_ARCHIVE_REPLAY;
test.skipIf(!revision)(
  "replays real archive policies without touching either checkout",
  async () => {
    if (!revision || !/^[a-f0-9]{7,40}$/.test(revision))
      throw new Error("Expected frontend commit SHA");
    const historical = (path: string) =>
      execFileSync("git", ["show", `${revision}:frontend/${path}`], {
        cwd: FRONTEND_ROOT,
        maxBuffer: 64 * 1024 * 1024,
      });
    const old = JSON.parse(historical("package.json").toString()).version;
    const next = JSON.parse(readFileSync(join(FRONTEND_ROOT, "package.json"), "utf8")).version;
    const root = mkdtempSync(join(tmpdir(), "archive-replay-"));
    try {
      for (const { slug, mode } of tarballPolicy()) {
        const name = `${slug}-${next}.tgz`;
        const incoming = join(HARNESS_DIST_NPM, name);
        const shipped = join(TARBALLS_DIR, name);
        const dest = join(root, name);
        const previous = join(root, `${slug}-previous.tgz`);
        writeFileSync(previous, historical(`build-overrides/tarballs/${slug}-${old}.tgz`));
        let retained = previous;
        if (mode === "hybrid") {
          try {
            verifyHybridUpgrade(previous, incoming);
          } catch (error) {
            if (
              !(error instanceof Error) ||
              !error.message.includes("missing client service registration")
            )
              throw error;
            process.stdout.write(`Replay requires reviewed client: ${slug}\n`);
            verifyHybridUpgrade(shipped, incoming);
            retained = shipped;
          }
        }
        await publishArchive(incoming, dest, retained, mode);
        const hostMatches = (await entry(dest, "index.js")).equals(
          await entry(incoming, "index.js"),
        );
        const matches =
          mode === "runtime" || mode === "static"
            ? readFileSync(dest).equals(readFileSync(incoming))
            : (await entry(dest, "client.js")).equals(await entry(shipped, "client.js"));
        expect({ slug, hostMatches, matches }).toEqual({ slug, hostMatches: true, matches: true });
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
  60000,
);
