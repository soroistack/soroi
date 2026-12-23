import { amountText } from "~/features/money/amount";

// Ways to get paid: checks, display and links. Pure, shared by the browser, the server and the phone app.

export const METHOD_KINDS = ["iban", "revolut", "paypal", "wise"] as const;
export type MethodKind = (typeof METHOD_KINDS)[number];

export const KIND_LABEL: Record<MethodKind, string> = {
  iban: "Bank transfer",
  revolut: "Revolut",
  paypal: "PayPal",
  wise: "Wise",
};

export type Checked =
  | { ok: true; value: string }
  | { ok: false; error: string };

// Characters per country, from the SWIFT IBAN registry.
const IBAN_LENGTHS: Record<string, number> = {
  AD: 24,
  AE: 23,
  AL: 28,
  AT: 20,
  AZ: 28,
  BA: 20,
  BE: 16,
  BG: 22,
  BH: 22,
  BR: 29,
  BY: 28,
  CH: 21,
  CR: 22,
  CY: 28,
  CZ: 24,
  DE: 22,
  DK: 18,
  DO: 28,
  EE: 20,
  EG: 29,
  ES: 24,
  FI: 18,
  FO: 18,
  FR: 27,
  GB: 22,
  GE: 22,
  GI: 23,
  GL: 18,
  GR: 27,
  GT: 28,
  HR: 21,
  HU: 28,
  IE: 22,
  IL: 23,
  IQ: 23,
  IS: 26,
  IT: 27,
  JO: 30,
  KW: 30,
  KZ: 20,
  LB: 28,
  LC: 32,
  LI: 21,
  LT: 20,
  LU: 20,
  LV: 21,
  MC: 27,
  MD: 24,
  ME: 22,
  MK: 19,
  MR: 27,
  MT: 31,
  MU: 30,
  NL: 18,
  NO: 15,
  PK: 24,
  PL: 28,
  PS: 29,
  PT: 25,
  QA: 29,
  RO: 24,
  RS: 22,
  SA: 24,
  SC: 31,
  SE: 24,
  SI: 19,
  SK: 24,
  SM: 27,
  ST: 25,
  SV: 28,
  TL: 23,
  TN: 24,
  TR: 26,
  UA: 29,
  VA: 22,
  VG: 24,
  XK: 20,
};

export function compactIban(text: string) {
  return text.replace(/[\s.-]/g, "").toUpperCase();
}

// The ISO 13616 check: move the first four characters to the end, letters become 10-35, the number mod 97 is 1.
function ibanChecksumOk(iban: string) {
  const moved = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (const char of moved) {
    const digits = /\d/.test(char) ? char : String(char.charCodeAt(0) - 55);
    for (const digit of digits) rest = (rest * 10 + Number(digit)) % 97;
  }
  return rest === 1;
}

export function checkIban(text: string): Checked {
  const iban = compactIban(text);
  if (!iban) return { ok: false, error: "Enter the IBAN." };
  if (!/^[A-Z]{2}/.test(iban))
    return {
      ok: false,
      error: "An IBAN starts with a country code, like EE or DE.",
    };
  const country = iban.slice(0, 2);
  const length = IBAN_LENGTHS[country];
  if (!length)
    return { ok: false, error: `${country} is not a country with IBANs.` };
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(iban))
    return {
      ok: false,
      error: "An IBAN has only letters and digits after the country code.",
    };
  if (iban.length !== length)
    return {
      ok: false,
      error: `An IBAN from ${country} has ${length} characters. This one has ${iban.length}.`,
    };
  if (!ibanChecksumOk(iban))
    return {
      ok: false,
      error: "This IBAN has a typo: its check digits do not match.",
    };
  return { ok: true, value: iban };
}

// "EE382200221020145685" gives "EE38 2200 2210 2014 5685".
export function formatIban(iban: string) {
  return iban.replace(/(.{4})(?=.)/g, "$1 ");
}

// Lists show only the country, the check digits and the last four characters.
export function maskIban(iban: string) {
  return `${iban.slice(0, 4)} •••• ${iban.slice(-4)}`;
}

export function checkHolder(text: string): Checked {
  const value = text.trim().replace(/\s+/g, " ");
  if (!value) return { ok: false, error: "Enter the account holder's name." };
  if (value.length > 70)
    return { ok: false, error: "Banks take at most 70 characters for a name." };
  return { ok: true, value };
}

const HANDLES: Record<
  Exclude<MethodKind, "iban">,
  { prefixes: RegExp; pattern: RegExp; example: string }
> = {
  revolut: {
    prefixes: /^(https?:\/\/)?(www\.)?revolut\.me\//i,
    pattern: /^[a-z0-9._-]{2,40}$/i,
    example: "revolut.me/yourname",
  },
  paypal: {
    prefixes: /^(https?:\/\/)?(www\.)?(paypal\.me\/|paypal\.com\/paypalme\/)/i,
    pattern: /^[a-z0-9]{1,20}$/i,
    example: "paypal.me/yourname",
  },
  wise: {
    prefixes: /^(https?:\/\/)?(www\.)?wise\.com\/pay\/me\//i,
    pattern: /^[a-z0-9._-]{2,40}$/i,
    example: "wise.com/pay/me/yourname",
  },
};

export function handleExample(kind: Exclude<MethodKind, "iban">) {
  return HANDLES[kind].example;
}

// Takes a full link, "@name" or "name" and keeps the name.
export function checkHandle(
  kind: Exclude<MethodKind, "iban">,
  text: string,
): Checked {
  const rule = HANDLES[kind];
  const value = text
    .trim()
    .replace(rule.prefixes, "")
    .replace(/^@/, "")
    .replace(/[/?#].*$/, "");
  if (!value)
    return { ok: false, error: `Enter your link, like ${rule.example}.` };
  if (!rule.pattern.test(value))
    return {
      ok: false,
      error: `That is not a ${KIND_LABEL[kind]} name. Paste your link, like ${rule.example}.`,
    };
  return { ok: true, value };
}

export function checkMethod(
  kind: MethodKind,
  value: string,
  holder: string,
): { ok: true; value: string; holder: string } | { ok: false; error: string } {
  if (kind !== "iban") {
    const handle = checkHandle(kind, value);
    return handle.ok ? { ...handle, holder: "" } : handle;
  }
  const iban = checkIban(value);
  if (!iban.ok) return iban;
  const name = checkHolder(holder);
  return name.ok ? { ok: true, value: iban.value, holder: name.value } : name;
}

// What a list shows: the IBAN masked, a link as it reads.
export function methodShort(kind: MethodKind, value: string) {
  if (kind === "iban") return maskIban(value);
  return `${HANDLES[kind].example.replace(/yourname$/, "")}${value}`;
}

// The page that takes the money. PayPal.me fills in the amount; Revolut and Wise links take none.
export function methodLink(
  kind: MethodKind,
  value: string,
  amount?: { minor: number; currency: string },
) {
  const name = encodeURIComponent(value);
  if (kind === "revolut") return `https://revolut.me/${name}`;
  if (kind === "wise") return `https://wise.com/pay/me/${name}`;
  if (kind === "paypal")
    return amount
      ? `https://paypal.me/${name}/${amountText(amount.minor, amount.currency)}${amount.currency}`
      : `https://paypal.me/${name}`;
  return null;
}

export function linkFillsAmount(kind: MethodKind) {
  return kind === "paypal";
}

export function paymentReference(groupName: string) {
  return `Soroi Split, ${groupName.trim()}`.slice(0, 140);
}

// The EPC QR code (EPC069-12, version 002) that European banking apps scan for a SEPA transfer.
// It carries euros only, from 0.01 to 999,999,999.99.
export function epcPayload(input: {
  name: string;
  iban: string;
  minor: number;
  currency: string;
  reference: string;
}) {
  if (input.currency !== "EUR") return null;
  if (input.minor < 1 || input.minor > 99_999_999_999) return null;
  return [
    "BCD",
    "002",
    "1",
    "SCT",
    "",
    input.name.slice(0, 70),
    input.iban,
    `EUR${amountText(input.minor, "EUR")}`,
    "",
    "",
    input.reference.slice(0, 140),
  ].join("\n");
}

// Recent payments to the viewer that they have not confirmed. Older ones stay quiet, so payments
// from before confirming existed do not all ask at once.
export const CONFIRM_WINDOW_DAYS = 14;

export function waitsForYou(
  entry: {
    kind: string;
    confirmedAt: Date | string | null;
    createdAt: Date | string;
    shares: { personId: string; owed: number }[];
  },
  youId: string | undefined,
  now: number,
) {
  return (
    entry.kind === "payment" &&
    !entry.confirmedAt &&
    youId !== undefined &&
    entry.shares.some((row) => row.personId === youId && row.owed > 0) &&
    now - new Date(entry.createdAt).getTime() <
      CONFIRM_WINDOW_DAYS * 24 * 60 * 60 * 1000
  );
}
