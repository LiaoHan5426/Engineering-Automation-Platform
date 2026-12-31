import { expect, test, vi } from "vite-plus/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decodeBlobs } from "../src/git-blobs.ts";

test("large Git batches split without losing order, duplicate elimination or bytes", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "blob-batch-"));
  try {
    execFileSync("git", ["init", "-q"], { cwd });
    const size = 16 * 1024 * 1024;
    const [a, b] = ["a", "b"].map((char) =>
      execFileSync("git", ["hash-object", "-w", "--stdin"], {
        cwd,
        input: Buffer.alloc(size, char),
        encoding: "utf8",
      }).trim(),
    );
    vi.resetModules();
    vi.doMock("../src/paths.ts", () => ({ HARNESS_DIR: cwd }));
    const { readBlobs } = await import("../src/git-blobs.ts");
    const blobs = readBlobs([a!, b!, a!]);
    expect([...blobs.keys()]).toEqual([a, b]);
    expect(blobs.get(a!)?.length).toBe(size);
    expect(blobs.get(b!)?.at(-1)).toBe("b");
  } finally {
    vi.doUnmock("../src/paths.ts");
    vi.resetModules();
    rmSync(cwd, { recursive: true, force: true });
  }
});

test("batch framing uses byte lengths, rejects reordered, truncated and trailing data", () => {
  const ids = ["a".repeat(40), "b".repeat(40)];
  const values = ["中文\n\0test", ""];
  const data = Buffer.from(
    values.map((v, i) => `${ids[i]} blob ${Buffer.byteLength(v)}\n${v}\n`).join(""),
  );
  expect([...decodeBlobs(ids, data).values()]).toEqual(values);
  expect(() => decodeBlobs(ids.toReversed(), data)).toThrow("Invalid Git blob header");
  expect(() => decodeBlobs(ids, data.subarray(0, -1))).toThrow("Truncated Git blob");
  expect(() => decodeBlobs(ids.slice(0, 1), data)).toThrow("Unexpected trailing Git batch data");
});
