import { isObject } from "./inference";

/**
 * Deep clone a value (primitives, Date, Arrays, plain objects).
 */
export function cloneDeep<T>(value: T): T {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (value instanceof Date) {
    return new Date(value.getTime()) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => cloneDeep(item)) as unknown as T;
  }
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value)) {
    result[key] = cloneDeep(val);
  }
  return result as T;
}

/**
 * Deep merge plain objects; arrays and primitives are overridden by later sources.
 */
export function deepMerge<T extends Record<string, unknown>>(
  target: T,
  ...sources: Array<Record<string, unknown> | undefined>
): T {
  const output: Record<string, unknown> = cloneDeep(target);
  for (const source of sources) {
    if (!isObject(source)) continue;
    for (const [key, val] of Object.entries(source)) {
      if (isObject(val) && isObject(output[key])) {
        output[key] = deepMerge(output[key], val);
      } else {
        output[key] = cloneDeep(val);
      }
    }
  }
  return output as T;
}
