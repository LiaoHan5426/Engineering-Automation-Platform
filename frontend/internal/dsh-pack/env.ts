import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";

const PATH_KEYS = new Set([
  "DSH_HOME",
  "DSH_DESKTOP_USER_DATA_DIR",
  "DSH_DESKTOP_PRIMARY_RUNTIME_DIR",
]);

function parseEnvFile(filePath: string): Record<string, string> {
  if (!existsSync(filePath)) return {};
  const entries: Record<string, string> = {};
  const content = readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key !== "") entries[key] = value;
  }
  return entries;
}

/**
 * Load `frontend/env/<name>.env` and optional `frontend/env/<name>.local.env`
 * without overriding variables already present in `process.env`.
 * Relative `DSH_HOME` / desktop path keys resolve against `frontendRoot`.
 */
export function loadFrontendEnv(frontendRoot: string, name: string): void {
  const envDir = join(frontendRoot, "env");
  const merged = {
    ...parseEnvFile(join(envDir, `${name}.env`)),
    ...parseEnvFile(join(envDir, `${name}.local.env`)),
  };
  for (const [key, rawValue] of Object.entries(merged)) {
    if (process.env[key] !== undefined && process.env[key] !== "") continue;
    process.env[key] =
      PATH_KEYS.has(key) && !isAbsolute(rawValue) ? resolve(frontendRoot, rawValue) : rawValue;
  }
}
