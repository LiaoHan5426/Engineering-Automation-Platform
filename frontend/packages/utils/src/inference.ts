export function isUndefined(val: unknown): val is undefined {
  return val === undefined;
}

export function isDefined<T>(val: T | undefined | null): val is T {
  return val !== undefined && val !== null;
}

export function isBoolean(val: unknown): val is boolean {
  return typeof val === "boolean";
}

export function isNumber(val: unknown): val is number {
  return typeof val === "number" && !Number.isNaN(val);
}

export function isString(val: unknown): val is string {
  return typeof val === "string";
}

export function isObject(val: unknown): val is Record<string, unknown> {
  return val !== null && typeof val === "object" && !Array.isArray(val);
}

export function isFunction(val: unknown): val is (...args: unknown[]) => unknown {
  return typeof val === "function";
}

export function isDate(val: unknown): val is Date {
  return val instanceof Date && !Number.isNaN(val.getTime());
}

export function isEmpty(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === "string" || Array.isArray(val)) return val.length === 0;
  if (val instanceof Map || val instanceof Set) return val.size === 0;
  if (typeof val === "object") return Object.keys(val).length === 0;
  return false;
}

export function isHttpUrl(path: string): boolean {
  return /^https?:\/\//.test(path);
}

export function isWindow(val: unknown): val is Window {
  return typeof window !== "undefined" && val === window;
}

export function isMacOs(): boolean {
  if (typeof navigator === "undefined") return false;
  return /macintosh|mac os x/i.test(navigator.userAgent);
}

export function isWindowsOs(): boolean {
  if (typeof navigator === "undefined") return false;
  return /windows|win32/i.test(navigator.userAgent);
}
