// Selling prices from Hetzner's exact decimal price strings. All maths is in BigInt, so no float error.

const DECIMAL = /^(\d+)(?:\.(\d+))?$/;
const SCALE_DIGITS = 12;
const SCALE = 10n ** BigInt(SCALE_DIGITS);
// Euro = 100 cents = 100_000 millicents.
const CENT = SCALE / 100n;
const MILLICENT = SCALE / 100_000n;
const BASIS_POINTS = 10_000n;

export const HOURS_PER_MONTH = 730;

function toScaled(value: string): bigint {
  const match = DECIMAL.exec(value.trim());
  if (!match) throw new Error(`Invalid price amount: ${value}`);
  const [, whole = "0", fraction = ""] = match;
  return BigInt(
    whole + fraction.padEnd(SCALE_DIGITS, "0").slice(0, SCALE_DIGITS),
  );
}

function ceilDiv(a: bigint, b: bigint) {
  return (a + b - 1n) / b;
}

export interface PriceFactor {
  // Integer count, e.g. GB of a volume.
  quantity?: number;
  // A decimal percentage of the price, e.g. "20" for backups.
  percent?: string;
  // Divides the price, e.g. HOURS_PER_MONTH to derive an hourly price from a monthly one.
  divisor?: number;
}

// Net price times the factor plus markup, in euro scaled by 1e12.
function scaledSellingPrice(
  net: string,
  markupBasisPoints: number,
  factor: PriceFactor,
) {
  const quantity = factor.quantity ?? 1;
  const divisor = factor.divisor ?? 1;
  if (
    !Number.isInteger(quantity) ||
    quantity < 0 ||
    !Number.isInteger(markupBasisPoints) ||
    markupBasisPoints < 0 ||
    !Number.isInteger(divisor) ||
    divisor < 1
  ) {
    throw new Error("Invalid price factor.");
  }
  let numerator =
    toScaled(net) *
    BigInt(quantity) *
    (BASIS_POINTS + BigInt(markupBasisPoints));
  let denominator = BASIS_POINTS * BigInt(divisor);
  if (factor.percent !== undefined) {
    numerator *= toScaled(factor.percent);
    denominator *= 100n * SCALE;
  }
  return { numerator, denominator };
}

// Selling price in whole cents, rounded up.
export function sellingCents(
  net: string,
  markupBasisPoints: number,
  factor: PriceFactor = {},
) {
  const { numerator, denominator } = scaledSellingPrice(
    net,
    markupBasisPoints,
    factor,
  );
  return Number(ceilDiv(numerator, denominator * CENT));
}

// Selling price in thousandths of a cent, rounded up. Hourly prices need this precision.
export function sellingMillicents(
  net: string,
  markupBasisPoints: number,
  factor: PriceFactor = {},
) {
  const { numerator, denominator } = scaledSellingPrice(
    net,
    markupBasisPoints,
    factor,
  );
  return Number(ceilDiv(numerator, denominator * MILLICENT));
}

// "20" or "17.5" percent to 2000 or 1750 basis points.
export function markupToBasisPoints(percent: number) {
  if (!Number.isFinite(percent) || percent < 0) {
    throw new Error(`Invalid markup percentage: ${percent}`);
  }
  return Math.round(percent * 100);
}
