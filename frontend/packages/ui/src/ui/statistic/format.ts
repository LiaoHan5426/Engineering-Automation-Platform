/** Format a numeric or string statistic value with optional precision and separators. */
export function formatStatisticValue(
  value: number | string,
  options: {
    precision?: number;
    groupSeparator?: string;
    decimalSeparator?: string;
    formatter?: (val: number | string) => string | number;
  } = {},
): string {
  if (options.formatter) {
    return String(options.formatter(value));
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return String(value ?? "");
  }

  const groupSeparator = options.groupSeparator ?? ",";
  const decimalSeparator = options.decimalSeparator ?? ".";
  const fixed =
    typeof options.precision === "number" && options.precision >= 0
      ? value.toFixed(options.precision)
      : String(value);

  const [rawInt = "", dec] = fixed.split(".");
  const sign = rawInt.startsWith("-") ? "-" : "";
  const digits = sign ? rawInt.slice(1) : rawInt;
  const groupedInt = groupSeparator
    ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, groupSeparator)
    : digits;

  return dec !== undefined
    ? `${sign}${groupedInt}${decimalSeparator}${dec}`
    : `${sign}${groupedInt}`;
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const pad3 = (n: number) => String(n).padStart(3, "0");

/** Format remaining milliseconds using tokens DD, HH, mm, ss, SSS. */
export function formatCountdown(remainingMs: number, format = "HH:mm:ss"): string {
  const safe = Math.max(0, remainingMs);
  const days = Math.floor(safe / 86_400_000);
  const hoursTotal = Math.floor(safe / 3_600_000);
  const hours = format.includes("DD") ? Math.floor((safe % 86_400_000) / 3_600_000) : hoursTotal;
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const millis = Math.floor(safe % 1000);

  return format
    .replace(/DD/g, pad2(days))
    .replace(/HH/g, pad2(hours))
    .replace(/mm/g, pad2(minutes))
    .replace(/ss/g, pad2(seconds))
    .replace(/SSS/g, pad3(millis));
}
