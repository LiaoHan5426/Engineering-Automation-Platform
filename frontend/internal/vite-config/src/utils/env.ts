import { loadEnv } from "vite-plus";
import type { ProxyOptions } from "vite-plus";

export interface ApplicationEnv {
  base: string;
  devHost?: string;
  port?: number;
  proxy?: Record<string, ProxyOptions>;
}

function parsePort(raw: string | undefined): number | undefined {
  if (raw === undefined || raw === "") return undefined;
  const port = Number(raw);
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) {
    throw new Error(`VITE_PORT must be an integer between 1 and 65535, received "${raw}"`);
  }
  return port;
}

function parseProxy(raw: string | undefined): Record<string, ProxyOptions> | undefined {
  if (raw === undefined || raw === "") return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`VITE_PROXY must be JSON, received "${raw}"`);
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error('VITE_PROXY must be a JSON object such as {"/api":"http://127.0.0.1:8080"}');
  }
  const proxy: Record<string, ProxyOptions> = {};
  for (const [prefix, target] of Object.entries(parsed)) {
    if (typeof target !== "string" || target === "") {
      throw new Error(`VITE_PROXY target for "${prefix}" must be a non-empty string`);
    }
    proxy[prefix] = { target, changeOrigin: true, ws: true };
  }
  return proxy;
}

/** Read `VITE_*` variables for `mode` from `envDir` and convert them into typed options. */
export function loadApplicationEnv(mode: string, envDir: string): ApplicationEnv {
  const env = loadEnv(mode, envDir, "VITE_");
  const devHost = env.VITE_DEV_HOST || undefined;
  const port = parsePort(env.VITE_PORT);
  const proxy = parseProxy(env.VITE_PROXY);
  return {
    base: env.VITE_BASE || "/",
    ...(devHost === undefined ? {} : { devHost }),
    ...(port === undefined ? {} : { port }),
    ...(proxy === undefined ? {} : { proxy }),
  };
}
