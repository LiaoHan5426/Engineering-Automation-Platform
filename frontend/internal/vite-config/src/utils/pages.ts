import { existsSync, globSync } from "node:fs";
import { join } from "node:path";

export interface PageAlias {
  /** Serve/output path relative to root, e.g. "login.html". */
  outputHtml: string;
  /** Source HTML path relative to root, e.g. "src/login/index.html". */
  sourceHtml: string;
}

/**
 * Resolve HTML page patterns or `{ outputName: sourceHtml }` maps into a rolldown `input` record.
 */
export function resolvePageInputs(
  root: string,
  patterns: readonly string[] | Record<string, string>,
): Record<string, string> {
  const input: Record<string, string> = {};
  if (!Array.isArray(patterns)) {
    for (const [key, relPath] of Object.entries(patterns)) {
      const normalized = relPath.replaceAll("\\", "/");
      if (!normalized.endsWith(".html")) {
        throw new Error(
          `application.pages entries must be .html files, "${key}" matched "${relPath}"`,
        );
      }
      const absPath = join(root, normalized);
      if (!existsSync(absPath)) {
        throw new Error(`application.pages entry "${key}" not found at ${absPath}`);
      }
      input[key] = absPath;
    }
    return input;
  }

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

export function resolvePageAliases(
  patterns: readonly string[] | Record<string, string> | undefined,
): PageAlias[] {
  if (!patterns || Array.isArray(patterns)) return [];
  const aliases: PageAlias[] = [];
  for (const [key, relPath] of Object.entries(patterns)) {
    const sourceHtml = relPath.replaceAll("\\", "/").replace(/^\.\//, "");
    const outputHtml = `${key}.html`;
    if (sourceHtml !== outputHtml) {
      aliases.push({ outputHtml, sourceHtml });
    }
  }
  return aliases;
}
