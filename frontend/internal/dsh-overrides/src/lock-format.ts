import { execFileSync } from "node:child_process";
import { basename, dirname } from "node:path";
import { deepStrictEqual } from "node:assert";
import { writeFileSync } from "node:fs";

export function formatBaseline(file: string, data: object) {
  const text = execFileSync("vp", ["fmt", `--stdin-filepath=${basename(file)}`], {
    cwd: dirname(file),
    input: JSON.stringify(data),
    encoding: "utf8",
  }).replaceAll("\r\n", "\n");
  deepStrictEqual(JSON.parse(text), data);
  return text;
}

export function writeBaseline(file: string, data: object) {
  writeFileSync(file, formatBaseline(file, data));
}
