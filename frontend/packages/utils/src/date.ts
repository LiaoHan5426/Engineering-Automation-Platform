export function formatDateTime(input: string | number | Date | null | undefined): string {
  if (!input) return "-";
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return String(input);
  return date.toLocaleString("zh-CN", { hour12: false });
}

export function formatTime(input: string | number | Date | null | undefined): string {
  if (!input) return "-";
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return String(input);
  return date.toLocaleTimeString("zh-CN", { hour12: false });
}
