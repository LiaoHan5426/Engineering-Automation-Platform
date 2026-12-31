import { execFileSync } from "node:child_process";
import { HARNESS_DIR } from "./paths.ts";

export function decodeBlobs(ids: readonly string[], data: Buffer) {
  const blobs = new Map<string, string>();
  let start = 0;
  for (const id of ids) {
    const end = data.indexOf(10, start);
    const header =
      end < 0 ? null : /^([a-f0-9]{40}) blob (\d+)$/.exec(data.toString("ascii", start, end));
    if (!header || header[1] !== id) throw new Error(`Invalid Git blob header for ${id}`);
    start = end + 1 + Number(header[2]);
    if (data[start] !== 10) throw new Error(`Truncated Git blob ${id}`);
    blobs.set(id, data.toString("utf8", end + 1, start));
    start++;
  }
  if (start !== data.length) throw new Error("Unexpected trailing Git batch data");
  return blobs;
}

const maxBuffer = 32 * 1024 * 1024;

export function readBlob(id: string) {
  return execFileSync("git", ["cat-file", "blob", id], { cwd: HARNESS_DIR, maxBuffer });
}

export function readBlobs(input: Iterable<string>) {
  const ids = [...new Set(input)];
  const result = new Map<string, string>();
  let batch: string[] = [];
  let bytes = 0;
  const flush = () => {
    if (!batch.length) return;
    const data = execFileSync("git", ["cat-file", "--batch"], {
      cwd: HARNESS_DIR,
      input: batch.join("\n") + "\n",
      maxBuffer,
    });
    for (const [id, text] of decodeBlobs(batch, data)) result.set(id, text);
    batch = [];
    bytes = 0;
  };
  // --batch-check uses the same ASCII headers as --batch, without the payloads.
  for (let i = 0; i < ids.length; i += 4096) {
    const group = ids.slice(i, i + 4096);
    if (group.some((id) => !/^[a-f0-9]{40}$/.test(id))) throw new Error("Invalid Git object id");
    const headers = execFileSync("git", ["cat-file", "--batch-check"], {
      cwd: HARNESS_DIR,
      input: group.join("\n") + "\n",
      encoding: "ascii",
    })
      .trimEnd()
      .split("\n");
    if (headers.length !== group.length) throw new Error("Unexpected Git batch header count");
    for (const [index, id] of group.entries()) {
      const header = headers[index]!;
      const match = /^([a-f0-9]{40}) blob (\d+)$/.exec(header);
      if (!match || match[1] !== id) throw new Error(`Invalid Git blob header for ${id}`);
      const size = Number(match[2]);
      if (size > maxBuffer) throw new Error(`Git blob ${id} exceeds ${maxBuffer} bytes: ${size}`);
      const frame = header.length + size + 2;
      if (bytes + frame > maxBuffer || batch.length === 128) flush();
      if (frame > maxBuffer) {
        result.set(id, readBlob(id).toString("utf8"));
        continue;
      }
      bytes += frame;
      batch.push(id);
    }
  }
  flush();
  return result;
}
