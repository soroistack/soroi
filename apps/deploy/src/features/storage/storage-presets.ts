// The simple storage page offers a few sizes. Advanced pages keep every option.

const TB = 1000 ** 4;

export const FILE_STORAGE_PRESETS_TB = [1, 5, 10] as const;

export interface StorageBoxTypeLike {
  name: string;
  sizeBytes: number;
  deprecated: boolean;
  prices: readonly { location: string; monthlyCents: number }[];
}

// The current type closest to each preset size. Hetzner sells 1, 5, 10 and 20 TB boxes.
export function fileStoragePresets<T extends StorageBoxTypeLike>(
  types: readonly T[],
) {
  const current = types.filter((type) => !type.deprecated);
  return FILE_STORAGE_PRESETS_TB.flatMap((terabytes) => {
    const target = terabytes * TB;
    const best = current.reduce<T | null>(
      (found, type) =>
        !found ||
        Math.abs(type.sizeBytes - target) < Math.abs(found.sizeBytes - target)
          ? type
          : found,
      null,
    );
    // Within 15 %: 1 TB is 1 TiB at Hetzner.
    return best && Math.abs(best.sizeBytes - target) / target < 0.15
      ? [{ terabytes, type: best }]
      : [];
  });
}

// The first location that sells every preset, preferring where the person's servers run.
export function fileStorageLocation(
  presets: readonly { type: StorageBoxTypeLike }[],
  preferred: readonly string[],
) {
  if (presets.length === 0) return null;
  const sold = (location: string) =>
    presets.every((preset) =>
      preset.type.prices.some((price) => price.location === location),
    );
  const fromServers = preferred.find(sold);
  if (fromServers) return fromServers;
  const all = presets[0]?.type.prices.map((price) => price.location) ?? [];
  return all.find(sold) ?? all[0] ?? null;
}

// "web-1-disk", then "web-1-disk-2", within the 55-character name limit.
export function diskNameFor(
  serverName: string | null,
  taken: readonly string[],
) {
  const base = `${(serverName ?? "data").slice(0, 44).replace(/[-._]+$/, "")}-disk`;
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let index = 2; ; index += 1) {
    const candidate = `${base}-${index}`;
    if (!used.has(candidate)) return candidate;
  }
}
