const UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

// 1 KB = 1000 bytes, as network tools count.
export function formatBytes(bytes: number) {
  let value = bytes;
  let unit = 0;
  while (Math.abs(value) >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${value.toFixed(value >= 100 || unit === 0 ? 0 : 1)} ${UNITS[unit]}`;
}

export function formatBytesPerSecond(bytes: number) {
  return `${formatBytes(bytes)}/s`;
}

export function formatPercent(value: number) {
  return value.toFixed(1);
}

// Traffic allowances are whole TB in Hetzner's price list.
export function formatTraffic(bytes: number | null) {
  if (bytes === null) return "—";
  return `${Number((bytes / 1024 ** 4).toFixed(1))} TB`;
}

// Memory in GB of 2^30 bytes, as server types state it.
export function formatMemoryGb(bytes: number) {
  return (bytes / 2 ** 30).toFixed(1);
}
