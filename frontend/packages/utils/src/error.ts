export function isNetworkError(err: unknown): boolean {
  if (err instanceof TypeError && /fetch|network|failed/i.test(err.message)) return true;
  const msg = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  return /network|failed to fetch|econnrefused|load failed/i.test(msg);
}

export function formatErrorMessage(err: unknown, fallback = "请求或连接异常"): string {
  if (!err) return fallback;
  if (typeof err === "string") return err || fallback;
  if (err instanceof Error) return err.message || fallback;
  const maybeObj = err as { message?: unknown; code?: unknown };
  if (typeof maybeObj.message === "string" && maybeObj.message) {
    return typeof maybeObj.code === "string" && maybeObj.code
      ? `${maybeObj.code} · ${maybeObj.message}`
      : maybeObj.message;
  }
  return fallback;
}
