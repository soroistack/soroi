import { CURRENCIES, parseAmount } from "~/features/money/amount";

// Reads text copied from an order or a receipt (Wolt, Bolt Food, a shop) in Estonian or English.
// Amounts are in minor units and cover the whole quantity. A discount is negative.
export type ReceiptLine = { name: string; quantity: number; amount: number };
export type Receipt = {
  title: string;
  lines: ReceiptLine[];
  total: number | null;
  // The currency of the text, when it is another one than the group's.
  otherCurrency: string | null;
};

// "2 x Pizza 8,90" can mean 8,90 together or each. other is the amount for the second reading.
type Found = ReceiptLine & { other: number };

// "$", "kr" and "¥" belong to several currencies, so they name none.
const SYMBOLS: Record<string, string> = {
  "€": "EUR",
  "£": "GBP",
  zł: "PLN",
  Kč: "CZK",
  "₴": "UAH",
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
// "2 x 8,90 €", "0,456 kg x 1,99 €/kg" or "8,90 € x 2".
const EACH = new RegExp(
  `(?<count>${COUNT})${UNIT}\\s*[x×*]\\s*(?<price>${PRICE})${PER}|(?<price2>${PRICE})${PER}\\s*[x×*]\\s*(?<count2>${COUNT})${UNIT}`,
  "iu",
);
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

// A separator before three digits groups thousands, because a price has at most two decimals.
function toMinor(price: string, currency: string) {
  const digits = price
    .replace(/[^\d.,\s]/g, "")
    .trim()
    .replace(/[\s.,](?=\d{3}(?!\d))/g, "");
  return parseAmount(digits, currency) ?? 0;
}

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
  const match = EACH.exec(text);
  if (match) {
    const part = match.groups!;
    count = Number((part.count ?? part.count2)!.replace(",", "."));
    each = toMinor((part.price ?? part.price2)!, currency);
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
          amount: Math.round(count * each),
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

function currencyOf(text: string) {
  const found = new Set(
    [...text.matchAll(PRICES)].flatMap((item) => {
      const sign = HAS_SIGN.exec(item[0])?.[0] ?? "";
      const code = SYMBOLS[sign] ?? sign.toUpperCase();
      return CURRENCIES.some((known) => known === code) ? [code] : [];
    }),
  );
  return found.size === 1 ? [...found][0]! : null;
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
  let items = 0;
  let itemsAboveTotal = false;
  let title = "";
  let anyPrice = false;
  // Lines without a price since the last price. In text from a web page the name stands above its price.
  let waiting: string[] = [];
  let waitingCount: number | null = null;

  for (const raw of text.split(/\r?\n/)) {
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
    if (!item.amount || SKIP.test(kind)) continue;
    if (VAT.test(kind) || ROUNDING.test(kind)) maybe.push(item);
    else if (SAVED.test(kind)) maybe.push({ ...item, amount: off });
    else if (DISCOUNT.test(kind))
      lines.push({ ...item, amount: off, other: off });
    else if (TOTAL.test(kind)) {
      if (total === null) itemsAboveTotal = items > 0;
      total = item.amount;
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

  const textCurrency = currencyOf(text);
  return {
    title: title || (lines[0]?.name ?? ""),
    lines: lines.map(({ name, quantity, amount }) => ({
      name,
      quantity,
      amount,
    })),
    total,
    otherCurrency: textCurrency === currency ? null : textCurrency,
  };
}
