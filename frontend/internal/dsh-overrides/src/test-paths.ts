import { existsSync, readFileSync } from "node:fs";
import ts from "typescript";
import { resolve } from "node:path";

/** Resolve workspace source aliases identically in Vitest and upgrade preflight. */
export function testSourceResolver(rootDir: string) {
  const basePath = resolve(rootDir, "internal/tsconfig/base.json");
  if (!existsSync(basePath)) return () => null;
  const { config } = ts.readConfigFile(basePath, (p) => readFileSync(p, "utf8"));
  const paths: Record<string, string[]> = config?.compilerOptions?.paths ?? {};
  const exact = new Map<string, string>();
  const prefixes: { prefix: string; targetDir: string }[] = [];
  for (const [key, targets] of Object.entries(paths)) {
    const rawTarget = targets?.[0];
    if (
      !rawTarget ||
      (!rawTarget.startsWith("./dsh-packages/") && !rawTarget.startsWith("./packages/"))
    )
      continue;
    const absTarget = resolve(rootDir, rawTarget);
    if (key.endsWith("/*")) {
      prefixes.push({ prefix: key.slice(0, -1), targetDir: absTarget.slice(0, -1) });
    } else if (existsSync(absTarget)) {
      exact.set(key, absTarget);
    }
  }
  return (source: string) => {
    const hit = exact.get(source);
    if (hit) return hit;
    for (const { prefix, targetDir } of prefixes) {
      if (source.startsWith(prefix)) {
        const candidate = resolve(targetDir, source.slice(prefix.length));
        if (existsSync(candidate)) return candidate;
      }
    }
    return null;
  };
}
