import {
  CURRENCIES,
  currencyDigits,
  parseAmount,
} from "~/features/money/amount";

// Reads text copied from an order or a receipt (Wolt, Bolt Food, a shop) in Estonian or English.
// Amounts are in minor units and cover the whole quantity. A discount is negative.
export type ReceiptLine = { name: string; quantity: number; amount: number };
export type Receipt = {
  title: string;
  lines: ReceiptLine[];
  total: number | null;
  // The currency of the text, when it is another one than the group's. A sign like "$" when several have it.
  otherCurrency: string | null;
};

// "2 x Pizza 8,90" can mean 8,90 together or each. other is the amount for the second reading.
type Found = ReceiptLine & { other: number };

// In lower case. "$" and "kr" belong to several currencies.
const SYMBOLS: Record<string, string[]> = {
  "€": ["EUR"],
  "£": ["GBP"],
  "¥": ["JPY"],
  "₴": ["UAH"],
  zł: ["PLN"],
  kč: ["CZK"],
  $: ["USD", "CAD", "AUD"],
  kr: ["SEK", "NOK", "DKK"],
};
const SIGN = `(?:[€£$₴¥]|(?<!\\p{L})(?:zł|Kč|kr|${CURRENCIES.join("|")})(?!\\p{L}))`;
const GROUPS = "(?<!\\d[.,:]?)(?:\\d{1,3}(?:[ .,]\\d{3})+|\\d+)";
const NUMBER = `${GROUPS}(?:[.,]\\d{1,2})?(?![.,:]?\\d)`;
const SIZE = "\\s*(?:%|(?:kg|g|l|ml|cl|dl|mm|cm|m|km)(?!\\p{L}))";
// Without a currency sign only a number with two decimals is a price, but not "1,50 l" or "18.45.10".
const CENTS = `${GROUPS}[.,]\\d{2}(?![.,:]?\\d|\\s?${SIGN}|${SIZE})`;
const PRICE = `(?:${SIGN}\\s?[-−–]?${NUMBER}|${NUMBER}\\s?${SIGN}|${CENTS})`;
const COUNT = "(?<![\\d.,])\\d+(?:[.,]\\d{1,3})?";
const UNIT = "(?:\\s*(?:tk|pcs|kg|g|l)(?!\\p{L})\\.?)?";
const PER = "(?:\\s*/\\s*\\p{L}+)?";

// "1,99 €/kg" is not a price to pay.
const PRICES = new RegExp(`${PRICE}(?!\\s*/)`, "giu");
const PRICE_PER_UNIT = new RegExp(`${PRICE}\\s*/\\s*\\p{L}+`, "giu");
const HAS_SIGN = new RegExp(SIGN, "iu");
const BY_MEASURE = /\/|\d\s*(?:kg|g|l)(?!\p{L})/iu;
// "2 x 8,90 €", "0,456 kg x 1,99 €/kg" or "8,90 € x 2".
const EACH = new RegExp(
  `(?<count>${COUNT})${UNIT}\\s*[x×*]\\s*(?<price>${PRICE})${PER}|(?<price2>${PRICE})${PER}\\s*[x×*]\\s*(?<count2>${COUNT})${UNIT}`,
  "iu",
);
const MAX_LINE = 1000;
const DATE = /\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d{4}-\d{2}-\d{2}/g;

const LEADING_COUNT = /^(\d{1,3})\s*(?:×|(?:x|\*|tk\.?|pcs)(?=\s))\s*/i;
const TRAILING_COUNT =
  /\s\(?(?:[x×]\s?(\d{1,3})|(\d{1,3})\s?(?:x|×|tk\.?|pcs))\)?$/i;
const ONLY_COUNT =
  /^(?:(?:kogus|qty|quantity):?\s*)?(?:[x×]\s?)?(\d{1,3})\s*(?:x|×|tk\.?|pcs)?$/i;

// These run on lower case text without accents: "Käibemaks" is "kaibemaks".
const VAT =
  /^(?:(?:sh|sis\w*|incl\w*|of which|millest)\W+|(?:kokku|total|summa)\W+)?(?:\d+\W*%\W*)?(?:km|kaibemaks|vat|tax|sales tax)\b/;
const ROUNDING = /\b(?:umard\w*|rounding)\b/;
const SAVED =
  /\b(?:saast|saastsi\w*|saastetud|saved|savings)\b|(?:kokku|total) (?:soodustus|allahindlus|discount)|(?:soodustus\w*|allahindlus\w*|discounts?) (?:kokku|total)/;
const SKIP =
  /vahesumma|\bsub-?\s?total|^items? total\b|\b(?:sularaha\w*|cash|vahetusraha|tagasi|kaardi\w*|pangakaart|card|visa|mastercard|apple pay|google pay|kinkekaart)\b|^(?:tooted|kaubad|items|products|order value|change|balance|payment)\b|^(?:kokku|total|summa)\b.*(?:km-ta|\bilma\b|\bexcl|\bwithout\b|\bbefore\b)/;
const DISCOUNT =
  /allahindlus|soodustus|sooduskood|\b(?:discount|promo|voucher|kupong|coupon|credits?|krediit)\b/;
const TOTAL =
  /^(?:kokku|kogusumma|summa|tasuda|maksta|tasutud|makstud|tellimuse summa|total|grand total|order total|amount (?:due|paid)|to pay|you paid|paid)\b/;
const PAID = /^(?:tasutud|makstud|amount paid|you paid|paid)\b/;
const CHANGE = /\b(?:tagasi|vahetusraha)\b|^change\b/;
const FEE =
  /kohaletoimetami|kojuvedu|\btarne|transport|kuller|tasu\b|pakend|jootraha|\b(?:delivery|courier|shipping|fee|packaging|tip)\b/;
const HEADING =
  /^(?:(?:sinu|teie|minu|your|my|the)\s)?(?:tellimus\w*|order\w*|kviitung|ostukviitung|arve\w*|tsekk|receipt|invoice|aitah|thank\w*|tanan|kuupaev|date|aadress|address|staatus|status|delivered|kohale toimetatud|tooted|items)\b/;
const FROM =
  /^(?:(?:(?:your )?order from|tellimus (?:kohast|restoranist|poest))\s+|(?:restoran|restaurant|kauplus|pood|store|merchant|kaupmees)\s*:\s*)(.+)$/i;

const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const clean = (text: string) =>
  text.replace(/\s+/g, " ").replace(/^[\s\-−–•·*+|:=]+|[\s\-−–•·*|:=.]+$/g, "");

const hasWord = (text: string) => /\p{L}{2}/u.test(text);

// A separator before three digits groups thousands, because a price has at most two decimals. Only a price
// per kilo or litre has three, like "1,739 €/l", and no thousands start with a zero.
function withoutGroups(price: string, currency: string, byMeasure = false) {
  const digits = price.replace(/[^\d.,\s]/g, "").trim();
  const decimals = byMeasure && currencyDigits(currency) > 0;
  return /^0[.,]\d{3}$/.test(digits) ||
    (decimals && /^\d+[.,]\d{3}$/.test(digits))
    ? digits
    : digits.replace(/[\s.,](?=\d{3}(?!\d))/g, "");
}

const toMinor = (price: string, currency: string) =>
  parseAmount(withoutGroups(price, currency), currency) ?? 0;

// Both numbers have at most three decimals. Whole thousandths keep a half cent exact, so it rounds up.
const thousandths = (text: string) =>
  Math.round(Number(text.replace(",", ".")) * 1000);

// The "-" in "Pizza - 9,50" is a dash, so a "-" with a space after it counts only at the start of a line.
function isNegative(before: string, price: string, after: string) {
  return (
    /[-−–]/.test(price) ||
    /(?:^|\s)[-−–]$|^\s*[-−–]\s?$|−\s?$/.test(before) ||
    /^-(?:\s|$)/.test(after)
  );
}

function readPrices(line: string, currency: string) {
  let text = line.replace(DATE, " ");
  const dated = text !== line;
  let count: number | null = null;
  let each = 0;
  let together = 0;
  const match = EACH.exec(text);
  if (match) {
    const part = match.groups!;
    const counted = (part.count ?? part.count2)!;
    const price = withoutGroups(
      (part.price ?? part.price2)!,
      currency,
      BY_MEASURE.test(match[0]),
    );
    const scale = 10 ** (6 - currencyDigits(currency));
    count = thousandths(counted) / 1000;
    each = Math.round((thousandths(price) * 1000) / scale);
    together = Math.round((thousandths(counted) * thousandths(price)) / scale);
    text = `${text.slice(0, match.index)}  ${text.slice(match.index + match[0].length)}`;
  }
  // Next to a date, "18.45" is a time.
  const prices = [...text.matchAll(PRICES)].filter(
    (item) => !dated || HAS_SIGN.test(item[0]),
  );
  const whole = count !== null && Number.isInteger(count) ? count : null;
  const last = prices.at(-1);
  if (!last)
    return count === null
      ? null
      : {
          name: clean(text),
          count: whole,
          amount: together,
          other: each,
          onlyEach: true,
        };

  const before = text.slice(0, last.index);
  const after = text.slice(last.index + last[0].length);
  const amount =
    toMinor(last[0], currency) * (isNegative(before, last[0], after) ? -1 : 1);
  // Shop receipts end a line with the VAT group: "1,78 A".
  let name = `${before} ${after.replace(/^-?\s*[A-Z*]?\s*$/, "")}`;
  for (const item of prices) name = name.replace(item[0], " ");
  name = name.replace(PRICE_PER_UNIT, " ");
  return {
    name: clean(name),
    count: whole,
    amount,
    other: amount,
    onlyEach: false,
  };
}

function takeCount(name: string) {
  const match = LEADING_COUNT.exec(name) ?? TRAILING_COUNT.exec(name);
  if (!match) return { name, count: null };
  return {
    name: clean(name.replace(match[0], "")),
    count: Number(match[1] ?? match[2]),
  };
}

function otherCurrency(text: string, currency: string) {
  let other: string | null = null;
  for (const [price] of text.matchAll(PRICES)) {
    const sign = HAS_SIGN.exec(price)?.[0];
    if (!sign) continue;
    const codes = SYMBOLS[sign.toLowerCase()] ?? [sign.toUpperCase()];
    if (codes.includes(currency)) return null;
    other ??= codes.length === 1 ? codes[0]! : sign;
  }
  return other;
}

// Reads a line's amount as a person typed it. Unlike an expense, a line may be below zero.
export function parseLineAmount(text: string, currency: string) {
  const minus = /^\s*[-−–]/.exec(text)?.[0] ?? "";
  const amount = parseAmount(text.slice(minus.length), currency);
  return amount && minus ? -amount : amount;
}

export function readReceipt(text: string, currency: string): Receipt {
  const lines: Found[] = [];
  // VAT, rounding and "you saved": mostly information, but sometimes part of the sum.
  const maybe: Found[] = [];
  let total: number | null = null;
  let totalIsPaid = false;
  let items = 0;
  let itemsAboveTotal = false;
  let title = "";
  let anyPrice = false;
  // Lines without a price since the last price. In text from a web page the name stands above its price.
  let waiting: string[] = [];
  let waitingCount: number | null = null;

  // No receipt has a line this long, and the patterns are slow on it.
  const rows = text.split(/\r?\n/).filter((row) => row.length <= MAX_LINE);
  for (const raw of rows) {
    const line = raw.replace(/\t/g, "  ").replace(/\s/g, " ").trim();
    if (!line) continue;
    title ||= FROM.exec(line)?.[1] ?? "";
    const found = readPrices(line, currency);
    if (!found) {
      const count = ONLY_COUNT.exec(line);
      if (count) waitingCount = Number(count[1]);
      // "+ extra cheese" and "(no onions)" describe an item, they do not name one.
      else if (hasWord(line) && !/^[+(•·]/.test(line)) waiting.push(line);
      continue;
    }

    const own = hasWord(found.name);
    const above =
      waiting.filter((item) => LEADING_COUNT.test(item)).at(-1) ??
      waiting.at(-1);
    if (!anyPrice) {
      const headers = own ? waiting : waiting.filter((item) => item !== above);
      title ||=
        headers.find(
          (item) => !HEADING.test(fold(item)) && !/^\d/.test(item),
        ) ?? "";
      anyPrice = true;
    }
    const { name, count } = takeCount(own ? found.name : clean(above ?? ""));
    const quantity = found.count ?? count ?? waitingCount ?? 1;
    waiting = [];
    waitingCount = null;

    if (!name) {
      // "2 x 0,89" below a line that already has its price gives the quantity.
      const previous = lines.at(-1);
      // A second price can be the one after a discount.
      if (previous && !found.onlyEach) previous.other = found.amount;
      else if (previous?.amount === found.amount) previous.quantity = quantity;
      continue;
    }

    const kind = fold(name);
    const item: Found = {
      name,
      quantity,
      amount: found.amount,
      other: found.count === null ? found.amount * quantity : found.other,
    };
    const off = -Math.abs(item.amount);
    // "Paid 10.00, change 2.50" costs 7.50.
    if (total !== null && totalIsPaid && CHANGE.test(kind)) {
      total -= Math.abs(item.amount);
      totalIsPaid = false;
    }
    if (!item.amount || SKIP.test(kind)) continue;
    if (VAT.test(kind) || ROUNDING.test(kind)) maybe.push(item);
    else if (SAVED.test(kind)) maybe.push({ ...item, amount: off });
    else if (DISCOUNT.test(kind))
      lines.push({ ...item, amount: off, other: off });
    else if (TOTAL.test(kind)) {
      if (total === null) itemsAboveTotal = items > 0;
      total = item.amount;
      totalIsPaid = PAID.test(kind);
    } else if (FEE.test(kind)) lines.push(item);
    // Below the total come VAT tables and card slips.
    else if (total === null || !itemsAboveTotal) {
      items += 1;
      lines.push(item);
    }
  }

  const sum = lines.reduce((all, item) => all + item.amount, 0);
  if (total !== null && sum !== total) {
    const missing = maybe.find((item) => sum + item.amount === total);
    if (missing) lines.push(missing);
    else if (lines.reduce((all, item) => all + item.other, 0) === total)
      for (const item of lines) item.amount = item.other;
  }

  return {
    title: title || (lines[0]?.name ?? ""),
    lines: lines.map(({ name, quantity, amount }) => ({
      name,
      quantity,
      amount,
    })),
    total,
    otherCurrency: otherCurrency(rows.join("\n"), currency),
  };
}
