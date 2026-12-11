export const isClient = typeof window !== "undefined" && typeof document !== "undefined";

export function unique<T>(items: readonly T[]): T[] {
  return Array.from(new Set(items));
}

export function uniqueByField<T extends Record<string, unknown>>(
  items: readonly T[],
  field: keyof T,
): T[] {
  const seen = new Set<unknown>();
  return items.filter((item) => {
    const key = item[field];
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
