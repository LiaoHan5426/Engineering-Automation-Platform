import { globSync } from "node:fs";
import { join } from "node:path";

/**
 * Resolve HTML page patterns into a rolldown `input` record. Keys are the
 * root-relative path without `.html`, so `domains/console/index.html` keeps its
 * directory in the build output and never collides with another `index.html`.
 */
export function resolvePageInputs(
  root: string,
  patterns: readonly string[],
): Record<string, string> {
  const input: Record<string, string> = {};
  for (const pattern of patterns) {
    const matches = globSync(pattern, { cwd: root }).map((file) => file.replaceAll("\\", "/"));
    if (matches.length === 0) {
      throw new Error(`application.pages pattern "${pattern}" matched no files under ${root}`);
    }
    for (const file of matches.toSorted()) {
      if (!file.endsWith(".html")) {
        throw new Error(
          `application.pages entries must be .html files, "${pattern}" matched "${file}"`,
        );
      }
      input[file.slice(0, -".html".length)] = join(root, file);
    }
  }
  return input;
}
