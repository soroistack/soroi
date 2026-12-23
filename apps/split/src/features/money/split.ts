export const SPLIT_MODES = ["equal", "exact", "percent", "shares"] as const;
export type SplitMode = (typeof SPLIT_MODES)[number];

// For "equal" the value is ignored, for "exact" it is the amount in minor units,
// for "percent" a percentage and for "shares" a weight.
export type SplitPart = { personId: string; value: number };
export type Owed = { personId: string; owed: number };

export type SplitResult =
  | { ok: true; owed: Owed[] }
  | { ok: false; error: string };

const fail = (error: string): SplitResult => ({ ok: false, error });

// Weights may have 4 decimals. BigInt keeps total * weight exact.
const SCALE = 10_000n;

// Largest remainder: everyone gets the rounded-down share, then the leftover minor units
// go one each to the largest fractions. Ties go to the earlier person, so the result is stable.
export function divide(total: number, weights: number[]): number[] {
  const scaled = weights.map((w) => BigInt(Math.round(w * Number(SCALE))));
  const sum = scaled.reduce((a, b) => a + b, 0n);
  if (sum === 0n) return weights.map(() => 0);
  const big = BigInt(total);
  const floors = scaled.map((w) => (big * w) / sum);
  const rests = scaled.map((w, i) => ({ i, rest: (big * w) % sum }));
  let left = Number(big - floors.reduce((a, b) => a + b, 0n));
  rests.sort((a, b) =>
    b.rest > a.rest ? 1 : b.rest < a.rest ? -1 : a.i - b.i,
  );
  const result = floors.map(Number);
  for (const { i } of rests) {
    if (left <= 0) break;
    result[i]! += 1;
    left -= 1;
  }
  return result;
}

export function splitOwed(
  total: number,
  mode: SplitMode,
  parts: SplitPart[],
): SplitResult {
  if (!Number.isInteger(total) || total <= 0)
    return fail("Give an amount above zero.");
  if (!parts.length) return fail("Pick at least one person.");
  if (new Set(parts.map((p) => p.personId)).size !== parts.length)
    return fail("A person is in the split twice.");
  if (parts.some((p) => !Number.isFinite(p.value) || p.value < 0))
    return fail("Amounts and shares cannot be negative.");

  let owed: number[];
  if (mode === "equal") {
    owed = divide(
      total,
      parts.map(() => 1),
    );
  } else if (mode === "exact") {
    if (parts.some((p) => !Number.isInteger(p.value)))
      return fail("Exact amounts must be whole minor units.");
    const sum = parts.reduce((a, p) => a + p.value, 0);
    if (sum !== total) return fail("The amounts do not add up to the total.");
    owed = parts.map((p) => p.value);
  } else if (mode === "percent") {
    const sum = parts.reduce((a, p) => a + Math.round(p.value * 10_000), 0);
    if (sum !== 100 * 10_000)
      return fail("The percentages must add up to 100.");
    owed = divide(
      total,
      parts.map((p) => p.value),
    );
  } else {
    if (parts.every((p) => p.value === 0))
      return fail("Give at least one person a share.");
    owed = divide(
      total,
      parts.map((p) => p.value),
    );
  }
  return {
    ok: true,
    owed: parts.map((p, i) => ({ personId: p.personId, owed: owed[i]! })),
  };
}

export type Payer = { personId: string; paid: number };

export function checkPayers(total: number, payers: Payer[]): string | null {
  if (!payers.length) return "Pick who paid.";
  if (new Set(payers.map((p) => p.personId)).size !== payers.length)
    return "A person is among the payers twice.";
  if (payers.some((p) => !Number.isInteger(p.paid) || p.paid <= 0))
    return "Each payer must pay more than zero.";
  if (payers.reduce((a, p) => a + p.paid, 0) !== total)
    return "The paid amounts do not add up to the total.";
  return null;
}
